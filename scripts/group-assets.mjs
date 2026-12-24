// Bounded, deterministic first-fit. The local simulation checks real receipt gas
// and reads back each asset before issuing the unsigned plan.
export function groupAssets(assets) {
  const groups = [];
  const limit = 14_450_000;
  const items = assets.map(item => {
    const chunks = Math.ceil(item.bytes.length/24575);
    return {...item, weight: 220*item.bytes.length+55000*chunks+56000};
  }).sort((a,b)=>b.weight-a.weight);
  for (const {key,bytes,weight} of items) {
    if(weight > limit) throw Error('Asset exceeds batch budget: '+key.join('/'));
    let group = groups.find(g=>g.weight+weight<=limit);
    if(!group){group={weight:0,items:[]};groups.push(group)}
    group.items.push([...key,bytes]);
    group.weight+=weight;
  }
  return groups.map(g=>g.items);
}
