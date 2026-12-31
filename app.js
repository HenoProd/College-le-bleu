const $ = (s) => document.querySelector(s);
$('#year').textContent = new Date().getFullYear();
const modal = $('#loginModal');
let supabaseClient = null;
let currentUser = null;
let currentProfile = null;
let books = [];

function openLogin(){ modal.hidden=false; document.body.style.overflow='hidden'; setTimeout(()=>$('#email').focus(),50); }
function closeLogin(){ modal.hidden=true; document.body.style.overflow=''; }
['#loginOpen','#heroLogin','#emptyLogin','#bannerLogin'].forEach(id=>$(id)?.addEventListener('click',openLogin));
$('#loginClose').addEventListener('click',closeLogin);
modal.addEventListener('click',e=>{if(e.target===modal)closeLogin();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)closeLogin();});
$('#menuToggle').addEventListener('click',()=>$('#mainNav').classList.toggle('open'));
document.querySelectorAll('#mainNav a').forEach(a=>a.addEventListener('click',()=>$('#mainNav').classList.remove('open')));
document.querySelectorAll('.level-card').forEach(btn=>btn.addEventListener('click',()=>{ $('#levelFilter').value=btn.dataset.level; renderBooks(); $('#catalogue').scrollIntoView({behavior:'smooth'}); }));
$('#searchInput').addEventListener('input',renderBooks);
$('#levelFilter').addEventListener('change',renderBooks);
$('#subjectFilter').addEventListener('change',renderBooks);

function message(text, bad=false){ const el=$('#loginMessage'); el.textContent=text; el.classList.toggle('error',bad); }
function setSessionUI(){
  const logged=!!currentUser;
  $('#loginOpen').textContent=logged?'Mon espace':'Connexion';
  $('#bannerLogin').textContent=logged?'Ouvrir mon espace':'Accéder à mon espace';
  $('#sessionBar').hidden=!logged;
  if(logged){
    $('#sessionName').textContent=currentProfile?.full_name || currentUser.email;
    $('#sessionRole').textContent=currentProfile?.role || 'profil en attente';
    $('#adminPanel').hidden=currentProfile?.role!=='admin';
  } else { $('#adminPanel').hidden=true; }
}

async function loadProfile(){
  const {data,error}=await supabaseClient.from('profiles').select('id,full_name,email,role,class_id,option_id,active').eq('id',currentUser.id).maybeSingle();
  if(error) throw error;
  currentProfile=data;
  if(data && !data.active) { await supabaseClient.auth.signOut(); currentUser=null; currentProfile=null; throw new Error('Ce compte est désactivé. Contactez l’administration.'); }
}
async function loadBooks(){
  if(!supabaseClient) return;
  const {data,error}=await supabaseClient.from('books').select('id,title,author,description,level,published,allow_download,class_id,option_id,subjects(name),documents(id,file_name)').eq('published',true).order('created_at',{ascending:false});
  if(error){ console.error(error); $('#bookGrid').innerHTML='<div class="empty-state"><b>Catalogue momentanément indisponible</b><p>Vérifiez les paramètres Supabase et les politiques d’accès.</p></div>'; return; }
  books=data||[]; renderBooks();
}
function renderBooks(){
  const q=$('#searchInput').value.trim().toLocaleLowerCase('fr');
  const level=$('#levelFilter').value, subject=$('#subjectFilter').value;
  const visible=books.filter(b=>(!level||b.level===level)&&(!subject||(b.subjects?.name||'')===subject)&&(!q||[b.title,b.author,b.description,b.level,b.subjects?.name].join(' ').toLocaleLowerCase('fr').includes(q)));
  if(!visible.length){ $('#bookGrid').innerHTML='<div class="empty-state"><span>▤</span><b>Aucun livre trouvé</b><p>Essayez une autre recherche ou revenez plus tard.</p></div>'; return; }
  $('#bookGrid').innerHTML=visible.map(b=>`<article class="book-card"><div class="book-cover"><span>COLLÈGE LE BLEU</span><strong>${escapeHTML(b.title)}</strong><small>${escapeHTML(b.subjects?.name||b.level)}</small></div><div class="book-info"><span class="book-tag">${escapeHTML(b.level)}${b.subjects?.name?' · '+escapeHTML(b.subjects.name):''}</span><h3>${escapeHTML(b.title)}</h3><p>${escapeHTML(b.author||'Auteur non renseigné')}</p><div class="book-actions"><button class="btn btn-blue" data-read="${b.id}">Lire</button>${b.allow_download?`<button class="btn btn-light" data-download="${b.id}">Télécharger</button>`:''}</div></div></article>`).join('');
  document.querySelectorAll('[data-read]').forEach(btn=>btn.addEventListener('click',()=>openBook(btn.dataset.read,false)));
  document.querySelectorAll('[data-download]').forEach(btn=>btn.addEventListener('click',()=>openBook(btn.dataset.download,true)));
}
function escapeHTML(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function openBook(id,download){
  if(!currentUser){ openLogin(); message('Connectez-vous pour accéder à ce document.',true); return; }
  const {data:doc,error}=await supabaseClient.from('documents').select('storage_path,file_name').eq('book_id',id).limit(1).maybeSingle();
  if(error||!doc){ alert('Document introuvable ou accès refusé.'); return; }
  const book=books.find(b=>b.id===id);
  if(download){ const {data:allowed,error:permissionError}=await supabaseClient.rpc('can_download_book',{book_uuid:id}); if(permissionError||!allowed){ alert('Le téléchargement n’est pas autorisé pour ton profil.'); return; } }
  const {data,error:signError}=await supabaseClient.storage.from('library-pdfs').createSignedUrl(doc.storage_path,120);
  if(signError||!data?.signedUrl){ alert('Accès au PDF refusé. Vérifiez les autorisations.'); return; }
  if(download){ const a=document.createElement('a'); a.href=data.signedUrl; a.download=doc.file_name; a.target='_blank'; a.click(); }
  else window.open(data.signedUrl,'_blank','noopener');
  await supabaseClient.from('reading_history').insert({user_id:currentUser.id,book_id:id});
}

$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!supabaseClient){message('Connexion indisponible : configuration Supabase manquante.',true);return;}
  const email=$('#email').value.trim(), password=$('#password').value;
  const submit=$('#loginForm button[type=submit]'); submit.disabled=true; message('Connexion en cours…');
  const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});
  submit.disabled=false;
  if(error){message('Connexion impossible : '+error.message,true);return;}
  currentUser=data.user;
  try{await loadProfile();}catch(err){message(err.message,true);return;}
  closeLogin(); setSessionUI(); await loadBooks();
});
$('#logoutBtn').addEventListener('click',async()=>{await supabaseClient.auth.signOut();currentUser=null;currentProfile=null;setSessionUI();});

$('#bookUploadForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(currentProfile?.role!=='admin'){alert('Action réservée à l’administrateur.');return;}
  const form=e.currentTarget, file=$('#pdfFile').files[0];
  if(!file||file.type!=='application/pdf'){alert('Sélectionnez un fichier PDF.');return;}
  const title=$('#bookTitle').value.trim();
  const payload={title,author:$('#bookAuthor').value.trim()||null,description:$('#bookDescription').value.trim()||null,level:$('#bookLevel').value,published:$('#bookPublished').checked,allow_download:$('#bookDownload').checked,uploaded_by:currentUser.id};
  const {data:subject}=await supabaseClient.from('subjects').select('id').eq('name',$('#bookSubject').value).maybeSingle();
  if(subject?.id) payload.subject_id=subject.id;
  const btn=form.querySelector('button[type=submit]');btn.disabled=true;btn.textContent='Envoi du PDF…';
  const {data:book,error}=await supabaseClient.from('books').insert(payload).select('id').single();
  if(error){alert('Erreur de création du livre : '+error.message);btn.disabled=false;btn.textContent='Ajouter le livre';return;}
  const path=`${book.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
  const {error:uploadError}=await supabaseClient.storage.from('library-pdfs').upload(path,file,{contentType:'application/pdf',upsert:false});
  if(uploadError){await supabaseClient.from('books').delete().eq('id',book.id);alert('Échec du dépôt PDF : '+uploadError.message);btn.disabled=false;btn.textContent='Ajouter le livre';return;}
  const {error:docError}=await supabaseClient.from('documents').insert({book_id:book.id,storage_path:path,file_name:file.name,mime_type:'application/pdf',file_size:file.size});
  if(docError){alert('Le PDF est envoyé mais sa fiche documentaire n’a pas été créée : '+docError.message);}
  const accessRows=['admin','professeur','eleve'].map(role=>({book_id:book.id,role,can_read:true,can_download:payload.allow_download}));
  const {error:accessError}=await supabaseClient.from('book_access').insert(accessRows);
  if(accessError) console.warn('Livre créé, mais autorisations par rôle à vérifier :',accessError.message);
  form.reset();btn.disabled=false;btn.textContent='Ajouter le livre';alert('Livre ajouté. Pensez à configurer ses autorisations de lecture dans Supabase.');await loadBooks();
});

async function init(){
  if(!window.supabase||!window.CL_SUPABASE_URL||!window.CL_SUPABASE_PUBLISHABLE_KEY){message('Configuration Supabase non chargée.',true);return;}
  supabaseClient=window.supabase.createClient(window.CL_SUPABASE_URL,window.CL_SUPABASE_PUBLISHABLE_KEY);
  const {data}=await supabaseClient.auth.getSession();
  currentUser=data.session?.user||null;
  if(currentUser){try{await loadProfile();}catch(err){console.error(err);}}
  setSessionUI(); await loadBooks();
  supabaseClient.auth.onAuthStateChange(async(_event,session)=>{
    currentUser=session?.user||null;
    if(currentUser){try{await loadProfile();}catch(err){console.error(err);}}
    else currentProfile=null;
    setSessionUI();
  });
}
init();
