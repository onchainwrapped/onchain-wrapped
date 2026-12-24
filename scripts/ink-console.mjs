// The original release is permanently review-only here. Private approval for a
// successor release must follow a revalidated owner, a reviewed plan and a new budget.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Wallet,formatEther,getAddress} from 'ethers';
import {check,validate,digest,LIMIT,OPTIONAL_LIMIT} from './ink-plan.mjs';
import {publicCost,publicReads,urls} from './ink-network.mjs';
import {review,nextReserve} from './ink-runner.mjs';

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
 if(state.completed<36)console.log('Proxima etapa:',state.completed+1,'Reserva da taxa:',amount(nextReserve(plan,state)));
 if(state.balance<nextReserve(plan,state))console.log('Falta gas para esta etapa.');
 else if(q.estimate>state.balance)console.log('Execucao parcial. Para quando faltar gas e preserva o progresso.');
 if(state.interrupted)console.log('Etapa interrompida. Apenas a mesma transacao pode ser retomada.');
}
export async function broadcast(raw){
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
 check(args.length===0||(args.length===1&&args[0]==='--review'),'comando desconhecido');
 const input=readFileSync(join(root,'release.json'));
 const sha=readFileSync(join(root,'digest.txt'),'utf8').trim();
 check(digest(input)===sha,'arquivo de revisao alterado');
 const plan=JSON.parse(input);
 check(validate(plan)===sha,'plano alterado');
 const net=publicReads(),dir=join(root,'journal');
 const state=await review(plan,sha,net,dir);
 display(plan,state);
 console.log('SOMENTE CONSULTA. Nenhuma assinatura ou transacao.');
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
