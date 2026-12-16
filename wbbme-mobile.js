// WBBME mobile helper: 9 marks = 10; manual signature crop; 90 KB JPEG
(()=>{
const ids=[
"fl_int_mark","sl_int_mark",
"cl_int_mark_0","cl_int_mark_1","cl_int_mark_2",
"cl_int_mark_3","cl_int_mark_4",
"ce_int_sub1_mark","ce_int_sub2_mark"
];
let n=0;
ids.forEach(id=>{
 let e=document.getElementById(id);
 if(e){
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,"10");
  e.dispatchEvent(new Event("input",{bubbles:true}));
  e.dispatchEvent(new Event("change",{bubbles:true}));
  n++;
 }
});
let target=document.getElementById("md_signature");
if(!target)return;

document.getElementById("wbbmeCrop")?.remove();

let s=document.createElement("style");
s.textContent=`
#wbbmeCrop{
 position:fixed;inset:0;z-index:2147483647;
 background:#111c;display:flex;align-items:center;
 justify-content:center;padding:10px;font:15px Arial
}
#wbbmeCrop .card{
 background:white;color:#222;border-radius:12px;
 padding:14px;width:min(680px,100%);
 max-height:95vh;overflow:auto
}
#wbbmeCrop button{
 padding:11px;border:0;border-radius:7px;
 background:#087f72;color:white;margin:5px
}
#wbbmeCrop .area{
 position:relative;display:inline-block;
 max-width:100%;line-height:0;
 touch-action:none;background:#222
}
#wbbmeCrop canvas{
 display:block;max-width:100%;
 max-height:55vh;width:auto;height:auto
}
#wbbmeCrop .crop{
 position:absolute;border:2px solid #00e5b0;
 background:#00e5b022;
 box-shadow:0 0 0 9999px #0007;
 touch-action:none
}
#wbbmeCrop .handle{
 position:absolute;right:-3px;bottom:-3px;
 width:25px;height:25px;border-radius:50%;
 background:#00e5b0;border:2px solid white
}
#wbbmeCrop .status{
 font-size:13px;color:#555;margin:8px 0
}`;

document.head.appendChild(s);

let root=document.createElement("div");
root.id="wbbmeCrop";
root.innerHTML=`
<div class="card">
 <b>Signature crop & upload</b>
 <p>Marks filled: ${n}/9. Take a clear photo of the signature, then crop it. You can also choose an existing image.</p>

 <input class="camera" type="file" accept="image/*" capture="environment" hidden>
 <input class="gallery" type="file" accept="image/*" hidden>

 <button class="choose">Open Camera / Take Photo</button>
 <button class="galleryBtn" style="background:#555">Choose from Gallery</button>

 <div class="stage" style="display:none;text-align:center;margin-top:10px">
  <div class="area">
   <canvas></canvas>
   <div class="crop"><i class="handle"></i></div>
  </div>
 </div>

 <div class="status">Target: 90 KB JPEG. Crop ratio is free; image is not stretched.</div>
 <button class="apply" disabled>Crop & attach</button>
 <button class="close" style="background:#666">Close</button>
</div>`;

document.body.append(root);

let $=q=>root.querySelector(q);
let file=$(".camera");
let gallery=$(".gallery");
let cv=$("canvas");
let cx=cv.getContext("2d");
let crop=$(".crop");
let area=$(".area");
let im=null;
let r={x:0,y:0,w:0,h:0};
let drag=null;

function paint(){
 crop.style.cssText+=
 `;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
}

function bound(){
 let b=cv.getBoundingClientRect();
 r.x=Math.max(0,Math.min(r.x,b.width-35));
 r.y=Math.max(0,Math.min(r.y,b.height-30));
 r.w=Math.max(35,Math.min(r.w,b.width-r.x));
 r.h=Math.max(30,Math.min(r.h,b.height-r.y));
 paint();
}

$(".choose").onclick=()=>file.click();
$(".galleryBtn").onclick=()=>gallery.click();function loadImage(e){
 let f=e.target.files&&e.target.files[0];
 if(!f)return;

 $(".status").textContent="Loading photograph…";

 let reader=new FileReader();

 reader.onload=()=>{
  let a=new Image();

  a.onload=()=>{
   im=a;

   let z=Math.min(
    1,
    900/a.naturalWidth,
    520/a.naturalHeight
   );

   cv.width=Math.round(a.naturalWidth*z);
   cv.height=Math.round(a.naturalHeight*z);

   cx.clearRect(0,0,cv.width,cv.height);
   cx.fillStyle="#fff";
   cx.fillRect(0,0,cv.width,cv.height);
   cx.drawImage(a,0,0,cv.width,cv.height);

   $(".stage").style.display="block";

   requestAnimationFrame(()=>{
    let b=cv.getBoundingClientRect();

    r={
     x:b.width*.05,
     y:b.height*.12,
     w:b.width*.9,
     h:b.height*.76
    };

    bound();
    $(".apply").disabled=false;
    $(".status").textContent="Crop your signature manually.";
   });
  };

  a.onerror=()=>{
   $(".status").textContent="Image format unsupported. Try JPEG.";
  };

  a.src=reader.result;
 };

 reader.onerror=()=>{
  $(".status").textContent="Could not access selected photograph.";
 };

 reader.readAsDataURL(f);
}

file.onchange=gallery.onchange=loadImage;

function pt(e){
 let b=area.getBoundingClientRect();
 return{
  x:e.clientX-b.left,
  y:e.clientY-b.top
 };
}

crop.onpointerdown=e=>{
 e.preventDefault();

 let p=pt(e);

 drag={
  resize:e.target.classList.contains("handle"),
  p,
  r:{...r}
 };

 crop.setPointerCapture(e.pointerId);
};

crop.onpointermove=e=>{
 if(!drag)return;

 let p=pt(e);
 let dx=p.x-drag.p.x;
 let dy=p.y-drag.p.y;

 if(drag.resize){
  r.w=drag.r.w+dx;
  r.h=drag.r.h+dy;
 }else{
  r.x=drag.r.x+dx;
  r.y=drag.r.y+dy;
 }

 bound();
};

crop.onpointerup=crop.onpointercancel=()=>{
 drag=null;
};

function blob(c,q){
 return new Promise((ok,no)=>{
  c.toBlob(
   b=>b?ok(b):no(Error("JPEG conversion failed")),
   "image/jpeg",
   q
  );
 });
   }async function make90(c){
 let w=c.width,h=c.height,out;

 for(let k=0;k<20;k++){
  let t=document.createElement("canvas");
  t.width=w;
  t.height=h;
  t.getContext("2d").drawImage(c,0,0,w,h);

  let lo=.12,hi=.98,best;

  for(let j=0;j<10;j++){
   let q=(lo+hi)/2;
   let b=await blob(t,q);

   if(b.size<=92160){
    best=b;
    lo=q;
   }else{
    hi=q;
   }
  }

  if(best){
   out=best;
   break;
  }

  w=Math.max(1,w*.85|0);
  h=Math.max(1,h*.85|0);
 }

 if(!out)throw Error("Cannot compress below 90 KB");

 if(out.size<92160){
  let a=new Uint8Array(await out.arrayBuffer());
  let p=2;

  while(p<a.length){
   if(a[p++]!==255)continue;
   while(a[p]===255)p++;

   let m=a[p++];

   if(m===218)break;
   if(m===217||m===1||(m>=208&&m<=215))continue;

   let len=(a[p]<<8)|a[p+1];
   if(!len)break;
   p+=len;
  }

  if(p<a.length){
   let d=92160-a.length;
   let k=Math.ceil(d/65537);
   let left=d-4*k;
   let parts=[a.subarray(0,p)];

   for(let i=0;i<k;i++){
    let v=Math.min(65533,left);
    left-=v;

    let x=new Uint8Array(v+4);
    x.set([255,254,(v+2)>>8,(v+2)&255]);
    parts.push(x);
   }

   parts.push(a.subarray(p));
   out=new Blob(parts,{type:"image/jpeg"});
  }
 }

 return new File(
  [out],
  "signature_90kb.jpg",
  {type:"image/jpeg"}
 );
}

$(".apply").onclick=async()=>{
 if(!im)return;

 let b=cv.getBoundingClientRect();
 let sx=cv.width/b.width;
 let sy=cv.height/b.height;

 let x=Math.max(0,Math.round(r.x*sx));
 let y=Math.max(0,Math.round(r.y*sy));

 let w=Math.max(
  1,
  Math.min(cv.width-x,Math.round(r.w*sx))
 );

 let h=Math.max(
  1,
  Math.min(cv.height-y,Math.round(r.h*sy))
 );

 let c=document.createElement("canvas");
 c.width=w;
 c.height=h;

 c.getContext("2d").drawImage(
  cv,x,y,w,h,0,0,w,h
 );

 $(".apply").disabled=true;
 $(".status").textContent="Processing…";

 try{
  let f=await make90(c);
  let dt=new DataTransfer();

  dt.items.add(f);
  target.files=dt.files;

  target.dispatchEvent(new Event("input",{bubbles:true}));
  target.dispatchEvent(new Event("change",{bubbles:true}));

  $(".status").textContent=
   "Attached "+(f.size/1024).toFixed(1)+
   " KB JPEG. Check the upload field, then submit.";

 }catch(e){
  $(".status").textContent=e.message;
  console.error(e);

 }finally{
  $(".apply").disabled=false;
 }
};

$(".close").onclick=()=>{
 root.remove();
 s.remove();
};

})();
