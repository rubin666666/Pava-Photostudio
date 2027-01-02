// Express and the static Pages build share the same responsive image choices.
module.exports = function homePhotos(page, saving = false) {
  return page.replace(
    /<source srcset="images\/gallery\/(IMG_[\d-]+\.webp)" type="image\/webp" \/>/g,
    (_,file)=>saving ? `<source srcset="/photo/320/${file}">`
      : `<source sizes="auto, (max-width:900px) 49vw, (min-width:2100px) 500px, min(33vw, 385px)" srcset="/photo/320/${file} 320w, /photo/640/${file} 640w, /photo/960/${file} 960w, /images/gallery/${file} 1200w">`
  ).replace(/<img src="\/images\/background\/(IMG_420[89]\.webp)"/g,
    (tag,file)=>tag+' fetchpriority="low" sizes="(max-width:900px) 53vw, 360px" srcset="'+
      (saving?'/photo/320/'+file:`/photo/320/${file} 320w, /photo/640/${file} 640w, /images/background/${file} 900w`)+'"'
  ).replace(/<img src="images\/gallery\/(IMG_[\d-]+\.webp)" alt="" loading="lazy"/g,
    (_,file)=>'<img src="images/gallery/'+file+'" alt="" loading="lazy" sizes="auto, (max-width:760px) 45vw, 290px" srcset="'+
      (saving?[320]:[320,640,960]).map(w=>'/photo/'+w+'/'+file+' '+w+'w').join(', ')+'"'
  );
};
