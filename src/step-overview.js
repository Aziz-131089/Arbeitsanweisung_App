// Keep the list transient. Navigation uses the card's stable ID, whereas
// numbers in the search always refer to the current document order.
let overviewRows = [];

function overviewRow(card,index) {
  const button = document.createElement('button');
  button.type='button';
  button.className='overview-row';
  const id=Number(card.dataset.stepId);
  if (id===activeStepId) button.setAttribute('aria-current','step');
  const label=document.createElement('span');
  label.className='overview-index';
  label.textContent=String(index+1);
  const title=document.createElement('span');
  title.className='overview-name';
  const status=document.createElement('span');
  status.className='overview-state';
  button.append(label,title,status);
  button.addEventListener('click',()=>{
    $('stepOverview').close();
    setActiveStep(id,true);
  });
  return {id,index:index+1,card,button,title,status};
}

function refreshStepOverview() {
  const query=$('overviewSearch').value.trim().toLocaleLowerCase('de-DE');
  const number=/^(?:schritt\s*|#)?(\d+)$/.exec(query);
  const filters=$('overviewFilters');
  const active=filters.querySelector('[aria-pressed="true"]').dataset.filter;
  const counts={all:0,picture:0,text:0};
  let visible=0, complete=0;
  for (const {id,index,card,button,title,status} of overviewRows) {
    const source=card.querySelector('.step-summary-status');
    title.textContent=card.querySelector('.step-summary-title').textContent;
    status.textContent=source.textContent;
    status.dataset.complete=source.dataset.complete;
    if (source.dataset.complete==='true') complete++;
    const matches=number ? Number(number[1])===index : !query ||
      ['kurztitel','taetigkeit','werkzeuge','sicherheit'].some(key=>
        $(key+'-'+id).value.toLocaleLowerCase('de-DE').includes(query));
    const missingPicture=!bildStatus[id].bildDataUrl;
    const missingText=!$('taetigkeit-'+id).value.trim();
    if (matches) {
      counts.all++;
      if (missingPicture) counts.picture++;
      if (missingText) counts.text++;
    }
    button.hidden=!matches || (active==='picture'&&!missingPicture) || (active==='text'&&!missingText);
    if (!button.hidden) visible++;
  }
  for (const button of filters.querySelectorAll('button')) {
    button.querySelector('span').textContent=String(counts[button.dataset.filter]);
  }
  $('overviewCount').textContent=visible+(visible===1?' Schritt':' Schritte');
  $('overviewProgress').textContent=complete+' von '+overviewRows.length+' mit Bild und Text';
  $('overviewMeter').max=overviewRows.length;
  $('overviewMeter').value=complete;
  $('overviewEmpty').hidden=visible!==0;
  $('overviewList').hidden=!visible;
}

function bindStepOverview() {
  const dialog=$('stepOverview'), search=$('overviewSearch'), list=$('overviewList');
  const filters=$('overviewFilters').querySelectorAll('button');
  const filterBy=key=>{
    for (const button of filters) button.setAttribute('aria-pressed',String(button.dataset.filter===key));
    refreshStepOverview();
    list.scrollTop=0;
  };
  $('stepJumpBtn').addEventListener('click',()=>{
    if (!ready || busy || dialog.open) return;
    overviewRows=stepCards().map(overviewRow);
    list.replaceChildren(...overviewRows.map(row=>row.button));
    search.value='';
    filterBy('all');
    const current=overviewRows.find(row=>row.id===activeStepId);
    $('overviewCurrent').textContent=current?'Aktuell · Schritt '+current.index:'';
    // Avoid automatically summoning the on-screen keyboard on touch devices.
    const focusSearch=matchMedia('(pointer: fine)').matches;
    $('overviewTitle').autofocus=!focusSearch;
    search.autofocus=focusSearch;
    dialog.showModal();
    current?.button.scrollIntoView({block:'nearest'});
  });
  $('closeOverview').addEventListener('click',() => dialog.close());
  dialog.addEventListener('close',()=>{
    if (dialog.open) return;
    overviewRows=[];
    search.value='';
    list.replaceChildren();
  });
  search.addEventListener('input',()=>{
    refreshStepOverview();
    list.scrollTop=0;
  });
  for (const button of filters) button.addEventListener('click',()=>filterBy(button.dataset.filter));
  $('overviewClear').addEventListener('click',()=>{
    search.value='';
    filterBy('all');
    search.focus();
  });
  dialog.addEventListener('keydown',event=>{
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key==='Escape') {
      event.preventDefault();
      dialog.close();
      return;
    }
    const inSearch=event.target===search;
    if (!inSearch && !list.contains(event.target)) return;
    const enter=inSearch && event.key==='Enter';
    if (!enter && !['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const rows=overviewRows.map(row=>row.button).filter(button=>!button.hidden);
    if (enter && rows.length===1) { rows[0].click(); return; }
    const index=rows.indexOf(event.target);
    if (event.key==='ArrowUp') (index>0?rows[index-1]:search).focus();
    else rows[index+1]?.focus();
  });
}
