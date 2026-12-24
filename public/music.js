const music = new Audio();
music.loop = true;
music.preload = 'none';
music.src = '/recap.mp3';
music.volume = 0.58;
let muted = false;
try { muted = localStorage.getItem('yappers_music_muted') === '1'; } catch {}
export const siteMusic = {
  get muted(){return muted},
  async start(){
    if(muted || document.hidden) return false;
    try { await music.play(); return true; } catch { return false; }
  },
  async toggle(){
    muted = !muted;
    try { localStorage.setItem('yappers_music_muted', muted ? '1' : '0'); } catch {}
    if(muted) music.pause();
    else await this.start();
  }
};
let resume = false;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){resume = !music.paused;music.pause()}
  else if(resume) void siteMusic.start();
});
