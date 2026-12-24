// One continuous sky for the whole custom show. Draw the two star textures
// once, then let the compositor move them independently behind the slides.
  function stars(near){
    const layer=document.createElement('canvas');
    layer.className=near?'bfq-stars bfq-near':'bfq-stars';
    const tile=near?1920:640;
    layer.width=1920+tile;
    layer.height=1260;
    const ctx=layer.getContext('2d');
    if(!ctx)return layer;
    // Stable positions on the operator and audience, including after a reopen.
    let seed=near?1763:3923;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const palette=['#c9e1ff','#edf7ff','#92bbec','#ffffff'];
    const count=near?236:285;
    for(let i=0;i<count;i++){
      const x=random()*tile,y=random()*layer.height;
      const r=near ? 1.1+random()*1.1 : .65+random()*.78;
      const colour=palette[Math.floor(random()*palette.length)];
      ctx.globalAlpha=near ? .58+random()*.37 : .28+random()*.38;
      // One extra tile lets the sky drift by exactly one repeat with no seam.
      for(let px=x-tile;px<layer.width+10;px+=tile){
        if(px < -10)continue;
        if(near&&r>1.72){
          const halo=ctx.createRadialGradient(px,y,0,px,y,r*4);
          halo.addColorStop(0,'#a6d2ff94');
          halo.addColorStop(1,'#85b9ff00');
          ctx.fillStyle=halo;
          ctx.fillRect(px-r*4,y-r*4,r*8,r*8);
        }
        ctx.fillStyle=colour;
        ctx.beginPath();ctx.arc(px,y,r,0,Math.PI*2);ctx.fill();
      }
    }
    return layer;
  }
document.querySelector('.sky').append(stars(false),stars(true))
