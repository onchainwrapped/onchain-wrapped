// Local console only. With no arguments or --review, the program can only read.
// A write session requires an explicit flag, a human terminal, a release-specific
// confirmation and the local password for the separately backed-up V3 keystore.
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {Wallet,formatEther,getAddress} from 'ethers';
import {stdin,stdout} from 'node:process';
import {check,validate,digest,LIMIT,OPTIONAL_LIMIT,END} from './ink-plan.mjs';
import {publicCost,publicReads,urls} from './ink-network.mjs';
import {review,runBatch} from './ink-runner.mjs';

function prompt(text,hidden=false){
 check(stdin.isTTY&&stdout.isTTY&&typeof stdin.setRawMode==='function','console local obrigatorio');
 return new Promise((resolve,reject)=>{
  let textIn='',done=false;
  const end=(error=false)=>{
   if(done)return;
   done=true;
   stdin.off('data',receive);stdin.off('end',cancel);stdin.off('error',cancel);
   stdin.setRawMode(false);stdin.pause();stdout.write('\n');
   if(error)reject(new Error('cancelado'));else resolve(textIn);
   textIn='';
  };
  const cancel=()=>end(true);
  const receive=buffer=>{
   for(const c of buffer){
    if(c==='\x03'||c==='\x04'||c==='\x1b')return end(true);
    if(c==='\r'||c==='\n')return end();
    if(c==='\x7f'||c==='\b'){
     if(textIn){textIn=Array.from(textIn).slice(0,-1).join('');if(!hidden)stdout.write('\b \b')}
    }else if(c>=' '&&textIn.length<1024){
     textIn+=c;if(!hidden)stdout.write(c);
    }
   }
  };
  stdin.setEncoding('utf8');stdin.setRawMode(true);
  stdin.on('data',receive);stdin.once('end',cancel);stdin.once('error',cancel);
  stdout.write(text);stdin.resume();
 });
}
const amount=v=>formatEther(v).replace('.',',')+' ETH';
function display(plan,state){
 const {cost:q}=state;
 const costs=publicCost(q);
 console.log('ONCHAIN WRAPPED   /   INK 57073   /   MINT FECHADO');
 console.log('Bloco',costs.block,'   ',costs.utc);
 console.log('Carteira:',plan.owner);
 console.log('Saldo na Ink:',amount(state.balance));
 console.log('Etapas confirmadas:',state.completed,'de 36. Apenas taxas de rede.');
 if(state.completed)console.log('Taxas registradas:',amount(state.used));
 console.log('TOTAL ESTIMADO:',amount(q.projected));
 console.log('Limite padrao:',amount(LIMIT));
 console.log('Execucao restante:',amount(q.execution),'  Dados e operador:',amount(q.l1+q.operator));
 console.log('O preco muda com a rede. A abertura do mint fica fora do lote.');
 if(state.completed===36)console.log('Lote concluido, arquivos conferidos. Mint fechado.');
 if(q.projected>OPTIONAL_LIMIT)console.log('ACIMA DO LIMITE MAXIMO. Aguarde taxas menores.');
 else if(q.exceeds)console.log('Acima do limite padrao. Publicacao apenas com autorizacao para o limite de '+amount(OPTIONAL_LIMIT)+'.');
 if(q.estimate>state.balance)console.log('Saldo abaixo da estimativa.');
 if(state.interrupted)console.log('Etapa interrompida. Apenas a mesma transacao pode ser retomada.');
}
async function broadcast(raw){
 const response=await fetch(urls[0],{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({id:1,jsonrpc:'2.0',method:'eth_sendRawTransaction',params:[raw]}),signal:AbortSignal.timeout(30000)});
 check(response.ok,'envio sem confirmacao');
 const result=await response.json();
 check(!result.error&&result.id===1&&typeof result.result==='string','envio sem confirmacao');
 return result.result;
}
export async function openLocalWallet(file,password,owner){
 try{
  const content=readFileSync(file,'utf8');
  const v=JSON.parse(content);
  check(v.version===3&&getAddress('0x'+v.address.replace(/^0x/i,''))===owner,'conta incorreta');
  const wallet=await Wallet.fromEncryptedJson(content,password);
  check(wallet.address===owner,'conta incorreta');
  return wallet;
 }catch{throw Error('cofre ou senha invalida')}
}
export async function main(args,root){
 const mode=args[0]||'--review';
 check((mode==='--review'&&args.length<=1)||(mode==='--authorize'&&args.length===1),'comando desconhecido');
 if(mode==='--authorize')check(stdin.isTTY&&stdout.isTTY,'console local obrigatorio');
 const input=readFileSync(join(root,'release.json'));
 const sha=readFileSync(join(root,'digest.txt'),'utf8').trim();
 check(digest(input)===sha,'arquivo de revisao alterado');
 const plan=JSON.parse(input);
 check(validate(plan)===sha,'plano alterado');
 const net=publicReads(),dir=join(root,'journal');
 const state=await review(plan,sha,net,dir);
 display(plan,state);
 if(mode==='--review'){
  console.log('SOMENTE CONSULTA. Nenhuma assinatura ou transacao.');
  return;
 }
 if(state.completed===36||state.cost.projected>OPTIONAL_LIMIT||state.balance<state.cost.estimate)return;
 const limit=state.cost.exceeds?OPTIONAL_LIMIT:LIMIT;
 const vault=process.env.OW_KEYSTORE||join(root,'owner-backup.json');
 check(existsSync(vault),'cofre portatil ausente');
 if(process.env.OW_KEYSTORE)check(digest(readFileSync(vault))===process.env.OW_KEYSTORE_SHA256,'cofre ou senha invalida');
 console.log('A autorizacao a seguir publica contratos REAIS na Ink. Nao abre o mint.');
 console.log('Responsavel:',plan.owner,'\nAutorizador dos vouchers:',plan.issuer);
 console.log('Enderecos previstos (arte, renderizador e colecao):');
 for(const address of plan.addresses)console.log('  '+address);
 console.log('3 criacoes, 32 gravacoes e 1 configuracao. Nenhuma transferencia de ETH ou de tokens.');
 console.log('A estimativa e conferida a cada etapa. Taxas efetivas de dados podem variar.');
 console.log('Guarde o cofre e o historico. Se faltar saldo ou a rede mudar, a sequencia para.');
 const approval='PUBLICAR '+sha.slice(0,8)+' '+formatEther(limit);
 console.log('O limite autorizado nesta execucao sera de '+amount(limit)+'.');
 check(await prompt('Para publicar na Ink, digite '+approval+': ')===approval,'cancelado');
 check(Date.now()<END*1000,'prazo encerrado');
 const wallet=await openLocalWallet(vault,await prompt('Senha do backup local (oculta): ',true),plan.owner);
 const progress=p=>console.log(p.completed+'/36',p.hash,'taxas',amount(p.used));
 const result=await runBatch({plan,sha,net,dir,signer:wallet,send:broadcast,progress,limit});
 console.log(result.completed+'/36 confirmadas. 253 arquivos conferidos. Mint fechado.');
}
export function explain(error){
 const txt=String(error?.message||'');
 const known=['comando desconhecido','console local obrigatorio','cancelado','cofre ou senha invalida','cofre portatil ausente','arquivo de revisao alterado',
  'plano alterado','prazo encerrado','envio sem confirmacao'];
 if(known.includes(txt))return txt;
 if(/deadline|stale chain|window elapsed/.test(txt))return 'Prazo encerrado ou relogio fora de sincronia.';
 if(/nonce|pending/.test(txt))return 'Confira se ha transacao pendente ou uso da carteira fora do lote.';
 if(/balance/.test(txt))return 'Saldo insuficiente na Ink.';
 if(/limit|fee protection/.test(txt))return 'Projecao acima do limite. Aguarde taxas menores.';
 if(/issuer|site/.test(txt))return 'Confira o estado do site e o autorizador de vouchers.';
 if(/read unavailable|network|fetch failed|time.?out/i.test(txt))return 'Leitura indisponivel. Tente conferir novamente.';
 return 'A verificacao parou. Preserve os registros e revise antes de prosseguir.';
}
