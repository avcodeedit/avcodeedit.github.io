(() => {
  'use strict';
  const data=window.AVCODEEDIT_DATA;
  if(!data)return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const abstract=$('abstract');
  if(abstract){
    const copy=abstract.textContent;
    const phrases=['1,026 editing tasks','3,024 editing goals',data.project.release_counts.editing_operations+' editing operations',
      'dual-level evaluation','edit correctness','reconstruction fidelity'];
    const highlights=phrases.map(text=>({text,index:copy.indexOf(text)})).filter(part=>part.index>=0).sort((a,b)=>a.index-b.index);
    const fragment=document.createDocumentFragment();let cursor=0;
    for(const part of highlights){
      fragment.appendChild(document.createTextNode(copy.slice(cursor,part.index)));
      const strong=document.createElement('strong');strong.textContent=part.text;fragment.appendChild(strong);
      cursor=part.index+part.text.length;
    }
    fragment.appendChild(document.createTextNode(copy.slice(cursor)));abstract.replaceChildren(fragment);
  }

  if(data.project.author_details.length){
    $('authors').hidden=false;
    $('authors').innerHTML='<span class="author-row">'+data.project.author_details.map(a=>'<span>'+(a.url?'<a href="'+esc(a.url)+'" target="_blank" rel="noopener">'+esc(a.name)+'</a>':esc(a.name))+'<sup>'+a.affiliation+'</sup></span>').join('')+'</span>';
    $('affiliations').hidden=false;
    $('affiliations').innerHTML=data.project.affiliations.map(a=>'<span class="affiliation-item"><sup>'+a.id+'</sup><a class="uni" href="'+esc(a.url)+'" target="_blank" rel="noopener" title="'+esc(a.name)+'"><img src="'+esc(a.logo)+'" alt="'+esc(a.name)+'"></a></span>').join('');
  }
  for(const [key,id,label] of [['arxiv','arxiv-link','arXiv'],['code','code-resource','Code'],['dataset','dataset-resource','Dataset']]){
    const url=data.project.links[key];
    const available=data.project.resource_links_enabled?.[key]===true;
    if(available&&url&&/^https?:\/\//.test(url)){
      const a=document.createElement('a');a.id=id;a.className='pill';a.href=url;a.target='_blank';a.rel='noopener';a.textContent='[ '+label+' ]';$(id).replaceWith(a);
    }
  }
  $('copy-bibtex').addEventListener('click',async()=>{
    const label=$('copy-bibtex-label');
    try{await navigator.clipboard.writeText($('bibtex').textContent);label.textContent='Copied';}
    catch{const range=document.createRange();range.selectNodeContents($('bibtex'));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);label.textContent='Select and copy';}
    window.setTimeout(()=>{label.textContent='Copy';},1800);
  });

  // The same header tiers, heat scales, controls and table classes as Compass.
  // Only AVCodeEdit's supplied columns and scores are substituted.
  const TIER={
    'Validity':['Objective','Validity'],
    'Video quality':['Objective','Video Quality'],
    'Audio quality':['Objective','Audio Quality'],
    'Audiovisual quality':['Objective','Audiovisual Quality'],
    'Task completion':['Subjective','Task Completion'],
    'Overall audiovisual quality':['Subjective','Overall Audiovisual Quality']
  };
  const tierColor={'Objective':'#376d9f','Subjective':'#596c83'};
  const subColor={'Validity':'#59667a','Video Quality':'#2e6679','Audio Quality':'#6b618b',
    'Audiovisual Quality':'#527a70','Task Completion':'#4c6b8f','Overall Audiovisual Quality':'#7d5a86'};
  const OBJECTIVE=[[246,249,254],[153,188,225]],SUBJECTIVE=[[248,249,252],[185,197,214]];
  const lerp=(a,b,t)=>Math.round(a+(b-a)*t);
  const heat=(scale,t)=>`rgb(${scale[0].map((value,i)=>lerp(value,scale[1][i],t)).join(',')})`;
  const isSubjective=m=>TIER[m.group][0]==='Subjective';
  const HARNESS={
    openai:'Codex', anthropic:'Claude Code', gemini:'Antigravity', kimi:'Kimi Code',
    qwen:'Qwen Code', zai:'ZCode', deepseek:'DSH', xiaomi:'MiMo Code'
  };
  const METRIC_COLUMNS={
    AS:'appearance-column', AVC:'correspondence-column', AVS:'synchronization-column',
    MS:'long-metric-column', FP:'long-metric-column', VP:'long-metric-column'
  };
  const modelHeading='Model<span class="harness-heading"> Native harness</span>';
  let setting='Overall',filter='all',sort=null,descending=true;

  function renderBoard(){
    const metrics=data.metrics.filter(m=>setting==='Overall'||['IF','FP'].includes(m.id));
    const get=(row,id)=>setting==='Overall'?row.metrics[id]:row.qa[setting]?.[id];
    const ranges=Object.fromEntries(metrics.map(m=>{
      const values=data.models.map(row=>get(row,m.id)?.value).filter(value=>value!=null);
      return [m.id,[Math.min(...values),Math.max(...values)]];
    }));
    const top=[],sub=[],starts=new Set();let previous=null;
    metrics.forEach((m,i)=>{
      if(m.group!==previous){starts.add(i);previous=m.group;}
      const [tier,name]=TIER[m.group];
      const lastTop=top.at(-1);if(lastTop?.name===tier)lastTop.count++;else top.push({name:tier,count:1});
      const lastSub=sub.at(-1);if(lastSub?.name===name)lastSub.count++;else sub.push({name,count:1});
    });
    $('board').querySelector('colgroup')?.remove();
    const columns=document.createElement('colgroup');
    const colHTML=m=>METRIC_COLUMNS[m.id]?`<col class="${METRIC_COLUMNS[m.id]}">`:'<col>';
    columns.innerHTML='<col class="model-column">'+metrics.map(colHTML).join('');
    $('board').prepend(columns);
    let header=`<tr class="head-t1"><th class="th-model" scope="col" rowspan="3">${modelHeading}</th>`;
    header+=top.map((g,i)=>`<th scope="colgroup" colspan="${g.count}"${i?' class="gsep"':''} style="color:${tierColor[g.name]}">${esc(g.name)}</th>`).join('');
    header+='</tr><tr class="head-t2">'+sub.map((g,i)=>`<th scope="colgroup" colspan="${g.count}"${i?' class="gsep"':''} style="color:${subColor[g.name]}">${esc(g.name)}</th>`).join('')+'</tr><tr class="head-metrics">';
    header+=metrics.map((m,i)=>{
      const name=m.name;
      const compact=name.split(' ').some(word=>word.length>10)?' compact':'';
      const active=sort===m.id?` active ${descending?'desc':'asc'}`:'';
      const tooltip=m.name+(['IF','FP'].includes(m.id)?' (%)':'')+' — higher is better';
      return `<th scope="col"${starts.has(i)?' class="gsep"':''} aria-sort="${sort===m.id?(descending?'descending':'ascending'):'none'}"><button class="sort${compact}${active}" data-sort="${m.id}" title="${esc(tooltip)}">${esc(name)}<span class="dir up" aria-hidden="true">↑</span></button></th>`;
    }).join('')+'</tr>';
    $('board').querySelector('thead').innerHTML=header;

    function rowHTML(row,baseline=false,shownMetrics=metrics){
      const label=baseline?'Baseline (Source video)':row.name;
      const name=`<span class="model-name">${baseline?'':`<img src="${esc(row.icon)}" alt="" loading="lazy">`}${esc(label)}</span>`;
      const harness=baseline?null:HARNESS[row.family];
      const identity=harness?`<span class="model-identity">${name}<span class="model-harness">${esc(harness)}</span></span>`:name;
      let html=`<tr data-model="${baseline?'baseline':row.id}" class="${baseline?'source-baseline':row.group==='open'?'open-model':''}"><td>${identity}</td>`;
      html+=shownMetrics.map((m,i)=>{
        const cell=baseline?data.baseline[m.id]:get(row,m.id);
        if(cell?.value==null)return `<td data-metric="${m.id}" class="pending${starts.has(i)?' gsep':''}">—</td>`;
        const [lo,hi]=ranges[m.id];const t=hi>lo?Math.max(0,Math.min(1,(cell.value-lo)/(hi-lo))):.5;
        return `<td data-metric="${m.id}" class="heat${cell.mark?' '+cell.mark:''}${starts.has(i)?' gsep':''}"${baseline?'':` style="background:${heat(isSubjective(m)?SUBJECTIVE:OBJECTIVE,t)}"`} title="${esc(label)}: ${esc(m.name)}: ${esc(cell.display)}"><span>${esc(cell.display)}</span></td>`;
      }).join('');
      return html+'</tr>';
    }
    function bodyHTML(shownMetrics){
      let body=setting==='Overall'?rowHTML(null,true,shownMetrics):'';
      for(const [group,access,label] of [['proprietary','closed','Proprietary Models'],['open','open','Open-weight Models']]){
        if(filter!=='all'&&filter!==access)continue;
        const rows=data.models.filter(row=>row.group===group);
        if(sort)rows.sort((a,b)=>((get(a,sort)?.value??-Infinity)-(get(b,sort)?.value??-Infinity))*(descending?-1:1));
        body+=`<tr class="grp-row grp-${access}"><th colspan="${shownMetrics.length+1}"><i></i>${label}</th></tr>`+rows.map(row=>rowHTML(row,false,shownMetrics)).join('');
      }
      return body;
    }
    $('board').querySelector('tbody').innerHTML=bodyHTML(metrics);
    // Narrow screens repeat model names in small vertical tables. No metric or
    // value is removed, and the sort/filter state remains shared with desktop.
    const groups=[];
    for(const metric of metrics){
      const last=groups.at(-1);
      if(last?.name===metric.group&&last.metrics.length<3)last.metrics.push(metric);
      else groups.push({name:metric.group,metrics:[metric]});
    }
    $('board-groups').innerHTML=groups.map((group,index)=>{
      const [tier,name]=TIER[group.name];
      const siblings=groups.filter(g=>g.name===group.name);
      const part=siblings.length>1?` (${siblings.indexOf(group)+1}/${siblings.length})`:'';
      const title=tier+': '+name+part;
      const headers=group.metrics.map(m=>{
        const active=sort===m.id?` active ${descending?'desc':'asc'}`:'';
        return `<th scope="col" aria-sort="${sort===m.id?(descending?'descending':'ascending'):'none'}"><button class="sort${active}" data-sort="${m.id}" title="${esc(m.name)} — higher is better">${esc(m.name)}<span class="dir up" aria-hidden="true">↑</span></button></th>`;
      }).join('');
      return `<section class="board-group-section" data-metric-group="${esc(group.name)}" aria-labelledby="board-group-${index}"><h3 id="board-group-${index}">${esc(title)}</h3><div class="board-group-panel"><table class="board board-group"><caption class="sr-only">${esc(setting+' results: '+title)}</caption><colgroup><col class="model-column">${group.metrics.map(colHTML).join('')}</colgroup><thead><tr class="head-metrics"><th class="th-model" scope="col">${modelHeading}</th>${headers}</tr></thead><tbody>${bodyHTML(group.metrics)}</tbody></table></div></section>`;
    }).join('');
    const ramp=(scale,label)=>`<span class="leg">${[0,.25,.5,.75,1].map(t=>`<i style="background:${heat(scale,t)}"></i>`).join('')}<em>${label}: darker is better</em></span>`;
    $('heat-legend').innerHTML=(setting==='Overall'?ramp(OBJECTIVE,'Objective'):'')+ramp(SUBJECTIVE,'Subjective');
    $('board-panel').setAttribute('aria-label',setting+' results');
    $('board').querySelector('caption').textContent=setting+' model results from the supplied manuscript.';
    document.querySelectorAll('[data-setting]').forEach(b=>{const selected=b.dataset.setting===setting;b.classList.toggle('active',selected);b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;});
    document.querySelectorAll('[data-filter]').forEach(b=>{const selected=b.dataset.filter===filter;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  }
  document.querySelectorAll('[data-setting]').forEach(b=>b.addEventListener('click',()=>{setting=b.dataset.setting;sort=null;renderBoard();}));
  document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;renderBoard();}));
  $('board-panel').addEventListener('click',event=>{
    const button=event.target.closest('[data-sort]');if(!button)return;
    const id=button.dataset.sort;
    if(sort!==id){sort=id;descending=true;}else if(descending){descending=false;}else{sort=null;descending=true;}
    renderBoard();[...$('board-panel').querySelectorAll(`[data-sort="${id}"]`)].find(b=>b.offsetParent)?.focus({preventScroll:true});
  });
  renderBoard();

})();
