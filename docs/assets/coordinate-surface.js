"use strict";

window.LROMCoordinateSurface = (() => {
  const ns = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const axes = [
    {label:"Radius Rᵥ [fm]",color:"#9bcdf7"},
    {label:"Depth Vᵥ [MeV]",color:"#e9ae83"},
    {label:"",color:"#c3b5e9"},
  ];

  const markerIndices=(length,count)=>new Set(Array.from({length:count},(_,i)=>count===1?Math.floor(length/2):Math.round(i*(length-1)/(count-1))));

  function create(onSelect) {
    const plot=$("surface-plot"), training=$("surface-training"), method=$("surface-method");
    let selection, azimuth=-.54, elevation=.38, pointer, frame;
    function add(name,attrs) {
      const element=document.createElementNS(ns,name);
      for(const [key,value] of Object.entries(attrs))element.setAttribute(key,value);
      plot.append(element);
      return element;
    }
    function triangleDepth(p,a,b,c){
      const [px,py]=p, [ax,ay,az]=a, [bx,by,bz]=b, [cx,cy,cz]=c;
      const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(det)<1e-8) return Infinity;
      const x=((by-cy)*(px-cx)+(cx-bx)*(py-cy))/det;
      const y=((cy-ay)*(px-cx)+(ax-cx)*(py-cy))/det, z=1-x-y;
      return x>=0&&y>=0&&z>=0?x*az+y*bz+z*cz:Infinity;
    }

    function draw(model, mode, depth, index, count) {
      selection=[model,mode,depth,index,count];
      const {meshR:radii,meshV:depths}=model, only=training.checked;
      const values=method.value==="galerkin"?model.galerkinSurface:model.surface;
      const r0=only?3.8:radii[0], r1=only?4.2:radii.at(-1), v0=only?40:35, v1=only?50:55;
      const inside=(r,v)=>r>=r0&&r<=r1&&v>=v0&&v<=v1;
      const domain=values.flatMap((row,j)=>row.flatMap((value,i)=>inside(radii[i],depths[j])?[value[mode]]:[]));
      const measured=model.depths.flatMap((v,j)=>model.radii.flatMap((r,i)=>inside(r,v)?[model.leastSquares[j][i][mode]]:[]));
      const low=Math.min(...domain,...measured), high=Math.max(...domain,...measured), span=Math.max(1e-12,high-low);
      const cos=Math.cos(azimuth),sin=Math.sin(azimuth),rise=Math.sin(elevation),tilt=Math.cos(elevation);
      const location=(r,v,a)=>{
        const x=2*(r-r0)/(r1-r0)-1, y=2*(v-v0)/(v1-v0)-1, z=(a-low)/span-.5;
        const along=x*sin+y*cos;
        return [350+145*(x*cos-y*sin),187-112*rise*along-147*tilt*z,112*tilt*along-147*rise*z];
      };
      const points=vertices=>vertices.map(([x,y])=>x+","+y).join(" ");
      const point=(v,r)=>location(radii[r],depths[v],values[v][r][mode]);
      const average=vertices=>vertices.reduce((sum,p)=>sum+p[2],0)/vertices.length;
      plot.replaceChildren();
      const coordinateName="a"+"₁₂₃₄₅₆₇₈"[mode];
      plot.setAttribute("aria-label",method.selectedOptions[0].text+" surface for "+coordinateName);
      const floor=[[r0,v0],[r1,v0],[r1,v1],[r0,v1]].map(([r,v])=>location(r,v,low));
      const origin=floor.reduce((front,p,i)=>p[2]<floor[front][2]?i:front,0);
      const start=floor[origin];
      const edges=[
        [start,floor[origin^1]],
        [start,floor[origin^3]],
        [start,location(origin===1||origin===2?r1:r0,origin>=2?v1:v0,high)],
      ];
      const queue=[];
      function enqueue(vertices,tag,attributes,title){
        queue.push({z:average(vertices),tag,attributes,title});
      }
      function line(start,end,color,width){
        enqueue([start,end],"line",{x1:start[0],y1:start[1],x2:end[0],y2:end[1],stroke:color,"stroke-width":width});
      }
      for (let i=0;i<4;i++) line(floor[i],floor[(i+1)%4],"#61718e",1);
      edges.forEach(([a,b],i)=>line(a,b,axes[i].color,2));
      const polygons=[];
      for(let v=0;v<depths.length-1;v++)for(let r=0;r<radii.length-1;r++){
        if(!inside(radii[r],depths[v])||!inside(radii[r+1],depths[v+1]))continue;
        const corners=[point(v,r),point(v,r+1),point(v+1,r+1),point(v+1,r)];
        const trained=depths[v]>=40&&depths[v+1]<=50&&radii[r]>=3.8&&radii[r+1]<=4.2;
        const height=(values[v][r][mode]-low)/span;
        polygons.push(corners);
        enqueue(corners,"polygon",{points:points(corners),
          fill:trained?"hsl(201 55% "+(28+24*height)+"%)":"hsl(25 46% "+(24+23*height)+"%)",
          stroke:trained?"#84bada":"#a87861","stroke-width":.4});
      }
      const slice=depths.indexOf(depth), dataSlice=model.depths.indexOf(depth);
      if(slice>=0&&depth>=v0&&depth<=v1)for(let i=1;i<radii.length;i++){
        if(inside(radii[i-1],depth)&&inside(radii[i],depth))
          line(point(slice,i-1),point(slice,i),"#ffe7b1",2.5);
      }
      const available=model.radii.flatMap((r,i)=>r>=r0&&r<=r1?[i]:[]);
      const indices=[...markerIndices(available.length,Math.min(count,available.length))].map(i=>available[i]);
      for(const [j,v] of model.depths.entries()){
        const visible=j===dataSlice?[...new Set([...indices,index])]:indices;
        for(const i of visible){
          const r=model.radii[i];
          if(!inside(r,v))continue;
          const a=model.leastSquares[j][i][mode], p=location(r,v,a),[cx,cy,z]=p;
          if(polygons.some(([a,b,c,d])=>Math.min(triangleDepth(p,a,b,c),triangleDepth(p,a,c,d))<z-.6))continue;
          const selected=j===dataSlice&&i===index;
          enqueue([p],"circle",{cx,cy,r:selected?6:3.6,fill:selected?"#fff3cc":"#d5e8f7",
            stroke:"#151e30","stroke-width":selected?1.4:.7,"data-point":"","data-depth":v,"data-index":i},
          "Least squares · "+v+" MeV · "+r.toFixed(3)+" fm · "+a.toPrecision(5));
        }
      }
      // Camera-depth sorting lets nearer faces and markers cover farther elements.
      queue.sort((a,b)=>b.z-a.z).forEach(({tag,attributes,title})=>{
        const element=add(tag,attributes);
        if(title){
          const label=document.createElementNS(ns,"title");label.textContent=title;element.append(label);
        }
      });
      const ranges=[[r0,r1],[v0,v1],[low,high]];
      const format=(value,i)=>i===0?value.toFixed(2):i===1?value.toFixed(0):value.toPrecision(3);
      const ticks=ranges.map(([min,max])=>[min,(min+max)/2,max]);
      const center=location((r0+r1)/2,(v0+v1)/2,(low+high)/2);
      const labels=[], names=[];
      edges.forEach(([a,b],i)=>{
        const dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy);
        // When an axis points into the screen, its values remain in the key below.
        if (length<24) return;
        const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
        const side=(mid[0]-center[0])*(-dy)+(mid[1]-center[1])*dx<0?-1:1;
        const nx=-dy/length*side, ny=dx/length*side;
        const values=[...ticks[i]];
        if ((i===0&&(origin===1||origin===2))||(i===1&&origin>=2)) values.reverse();
        const color=axes[i].color;
        values.forEach((value,j)=>{
          const x=a[0]+dx*j/2, y=a[1]+dy*j/2;
          add("line",{x1:x,y1:y,x2:x+nx*5,y2:y+ny*5,stroke:color,"pointer-events":"none"});
          if (j!==1||length>=62) labels.push({x,y,nx,ny,color,value:format(value,i),name:false});
        });
        names.push({x:mid[0],y:mid[1],nx,ny,color,value:axes[i].label||coordinateName,name:true});
      });
      const used=[];
      for (const {x,y,nx,ny,color,value,name} of [...labels,...names]) {
        const width=value.length*6.5;
        const offsets=name?[33,47,61]:[14,23,33];
        for (const offset of offsets) {
          const cx=x+nx*(offset+Math.abs(nx)*width/2), cy=y+ny*offset;
          const box=[cx-width/2,cy-8,cx+width/2,cy+8];
          if (box[0]<2||box[1]<2||box[2]>698||box[3]>383||
              used.some(([l,t,r,b])=>box[0]<r+3&&box[2]>l-3&&box[1]<b&&box[3]>t)) continue;
          used.push(box);
          const text=add("text",{x:cx,y:cy,"text-anchor":"middle","dominant-baseline":"central",
            color,class:name?"surface-axis-label surface-axis-name":"surface-axis-label","aria-hidden":"true"});
          text.textContent=value;
          break;
        }
      }
      $("surface-axis-key").replaceChildren(...axes.map(({label,color},i)=>{
        const item=document.createElement("span"), swatch=document.createElement("i");
        item.style.color=color;
        item.append(swatch,(label||coordinateName)+" · "+ticks[i].map(value=>format(value,i)).join(" / "));
        return item;
      }));
    }
    function redraw(){
      if(frame)return;
      frame=requestAnimationFrame(()=>{frame=null;if(selection)draw(...selection);});
    }
    function rotate(dx,dy){
      azimuth=(azimuth+dx)%(2*Math.PI);
      elevation=(elevation+dy)%(2*Math.PI);
      redraw();
    }
    plot.addEventListener("pointerdown",event=>{
      if(event.button!==0)return;
      pointer={id:event.pointerId,x:event.clientX,y:event.clientY,target:event.target.closest("[data-point]"),moved:false};
      plot.setPointerCapture(event.pointerId);
    });
    plot.addEventListener("pointermove",event=>{
      if(pointer?.id!==event.pointerId)return;
      const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
      if(!pointer.moved&&Math.hypot(dx,dy)<3)return;
      pointer.moved=true;pointer.x=event.clientX;pointer.y=event.clientY;
      rotate(dx*.009,dy*.008);
    });
    plot.addEventListener("pointerup",event=>{
      if(pointer?.id!==event.pointerId)return;
      const {target,moved}=pointer;pointer=null;
      if(!moved&&target)onSelect(+target.dataset.depth,+target.dataset.index);
    });
    plot.addEventListener("pointercancel",()=>{pointer=null;});
    plot.addEventListener("keydown",event=>{
      const move={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.11],ArrowDown:[0,-.11]}[event.key];
      if(move){event.preventDefault();rotate(...move);}
    });
    $("surface-reset").addEventListener("click",()=>{azimuth=-.54;elevation=.38;redraw();});
    for(const input of [training,method])input.addEventListener("input",redraw);
    return {draw};
  }
  return {create,markerIndices};
})();

