// The exact same rig, shading, clips and input handling as the website.
// No marketplace extension, remote asset, user or wallet is required.
import { Yapper3DStage } from './stage.mjs';

async function show() {
  const find = id => document.getElementById(id);
  const [traits, bg, aura, face] = JSON.parse(find('look').textContent);
  const layer = (id, data) => {
    const img = find(id);
    if (!data) { img.remove(); return; }
    img.src = 'data:image/png;base64,' + data;
    return img.decode();
  };
  const controls = find('clips');
  const stage = new Yapper3DStage(find('stage'), {
    onLost: window.unavailable,
    expressions: {[traits.expressions]: 'data:image/webp;base64,' + face}
  });
  await Promise.all([layer('bg', bg), layer('aura', aura), stage.init(null, traits)]);
  for (const [index, button] of Array.from(controls.children).entries()) {
    button.onclick = () => {
      stage.playClip(index);
      for (const b of controls.children) b.setAttribute('aria-pressed', String(b === button));
    };
  }
  controls.hidden = false;
  find('status').hidden = true;
  document.body.dataset.ready = 'true';
}
show().catch(window.unavailable);
