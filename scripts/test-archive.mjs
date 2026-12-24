// Inspect the CAR as an independent client. No IPFS pin, network, or real wallet.
import assert from 'node:assert/strict';
import {CarBufferReader} from '@ipld/car/buffer-reader';
import * as pb from '@ipld/dag-pb';
import {importer} from 'ipfs-unixfs-importer';
import {createHash} from 'node:crypto';

export function readArchive(bytes) {
  const reader=CarBufferReader.fromBytes(bytes);
  const [cid,...others]=reader.getRoots();
  assert.equal(others.length,0);assert.equal(cid.code,112);
  const visited=new Set();
  const checked=key=>{
    visited.add(key.toString());
    const block=reader.get(key);
    assert(block);
    assert.equal(key.multihash.code,18);
    assert.deepEqual(Buffer.from(key.multihash.digest),createHash('sha256').update(block.bytes).digest());
    return Buffer.from(block.bytes);
  };
  const {Data,Links}=pb.decode(checked(cid));
  assert.deepEqual([...Data],[8,1]);
  const files={};
  for(const link of Links) {
    assert([85,112].includes(link.Hash.code));
    assert(['image.svg','player.html'].includes(link.Name));
    assert(!files[link.Name]);
    const block=checked(link.Hash);
    if(link.Hash.code===85){
      assert.equal(block.length,link.Tsize);files[link.Name]=block;
    }else{
      const node=pb.decode(block);
      assert(node.Links.length>1);
      const chunks=node.Links.map(child=>{
        assert.equal(child.Hash.code,85);assert.equal(child.Name,'');
        const bytes=checked(child.Hash);assert.equal(bytes.length,child.Tsize);return bytes;
      });
      files[link.Name]=Buffer.concat(chunks);
      assert.equal(block.length+files[link.Name].length,link.Tsize);
    }
  }
  assert(files['image.svg']);assert.equal(Array.from(reader.blocks()).length,visited.size);
  return {cid:cid.toString(),files};
}

// Compare the packer's CID with a standard UnixFS importer, offline.
export async function folderCID(files) {
  const inputs=Object.entries(files).map(([path,content])=>({path,content}));
  let root;
  for await(const item of importer(inputs,{put:async cid=>cid},
     {cidVersion:1,rawLeaves:true,wrapWithDirectory:true,profile:'unixfs-v0-2015'})){
    if(item.path==='')root=item.cid.toString();
  }
  assert(root);return root;
}

export async function inspectUpload(form,wire) {
  assert.equal(form.has('car'),false);
  const parts=form.getAll('file');
  assert([1,2].includes(parts.length));
  const opts=JSON.parse(form.get('pinataOptions'));
  assert.deepEqual(opts,parts.length===1?{cidVersion:1,wrapWithDirectory:true}:{cidVersion:1});
  const names=parts.length===1?['image.svg']:['image.svg','player.html'];
  const files={};
  for (const [i,part] of parts.entries()){
    assert.equal(part.type,i?'text/html':'image/svg+xml');
    files[names[i]]=Buffer.from(await part.arrayBuffer());
  }
  const cid=await folderCID(files);
  assert.deepEqual(JSON.parse(form.get('pinataMetadata')),{name:cid});
  for(const [i,key] of names.entries()){
    const path=parts.length===1?key:cid+'/'+key;
    // Multipart parsers may strip directory names. Verify the actual wire filename.
    if(wire)assert(wire.includes('filename="'+path+'"'),'Missing filename '+key);
    else assert.equal(parts[i].name,path);
  }
  return {cid,files};
}
