/* Follow confirmed public YouTube broadcast IDs without a page reload. */
(() => {
  'use strict';
  const player=document.getElementById('youtube-live');
  const root=document.getElementById('exolife-live-status');
  if (!player || !root) return;
  const ko=document.documentElement.lang==='ko';
  const text=(en,kr)=>ko?kr:en;
  const channel='UCQK24dkduYeRA8e4Z-bfY2g';
  let current=null, stopped=false;
  const official=document.querySelector('.broadcast-link');
  async function update() {
    try {
      const response=await fetch(root.dataset.url,{cache:'no-store'});
      if (!response.ok) throw Error('metadata');
      const d=await response.json();
      const keys=['schema_version','channel_id','broadcast_id','watch_url','slot_start_kst','slot_end_kst','scheduled_boundary_kst','actual_start_utc','actual_end_utc','updated_at_utc','status'];
      if (Object.keys(d).some(k=>!keys.includes(k)) || d.schema_version!==1 || d.channel_id!==channel) throw Error('schema');
      if (d.status==='not_configured') {
        root.textContent=text('Broadcast rotation is awaiting setup. Use the existing YouTube player or official link.','방송 전환 설정 대기 중입니다. 기존 YouTube 재생 화면이나 공식 링크를 이용해 주세요.');return;
      }
      if (d.status!=='live' || !/^[A-Za-z0-9_-]{11}$/.test(d.broadcast_id) || d.watch_url!==`https://www.youtube.com/watch?v=${d.broadcast_id}`) throw Error('video');
      const updated=Date.parse(d.updated_at_utc), start=Date.parse(d.slot_start_kst), end=Date.parse(d.slot_end_kst);
      if (!Number.isFinite(updated) || !Number.isFinite(start) || !Number.isFinite(end) || end-start!==21600000 || Date.now()-updated>23400000 || updated>Date.now()+300000 || !Number.isFinite(Date.parse(d.actual_start_utc))) throw Error('time');
      if (d.broadcast_id!==current) {
        const embed=new URL(`https://www.youtube.com/embed/${d.broadcast_id}`);
        embed.search=new URLSearchParams({autoplay:'1',mute:'1',playsinline:'1',rel:'0',origin:location.origin});
        player.src=embed.href;current=d.broadcast_id;
      }
      if (official) official.href=d.watch_url;
      root.textContent=text('YouTube broadcast · ','YouTube 방송 · ')+`${d.slot_start_kst} → ${d.slot_end_kst} · `+text('actual start: ','실제 시작: ')+d.actual_start_utc;
    } catch {
      root.textContent=text('Broadcast metadata unavailable or awaiting an update. Check the official YouTube link.','방송 정보 확인 또는 갱신 대기 중입니다. 공식 YouTube 링크를 확인해 주세요.');
    }
    finally {if(!stopped)setTimeout(update,60000);}
  }
  window.addEventListener('pagehide',()=>{stopped=true;});
  update();
})();
