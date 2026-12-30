'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const tous = selecteur => [...document.querySelectorAll(selecteur)];
  const messageInitial = 'Je vous souhaite des matins pleins de projets, des soirées à rire ensemble et mille petits bonheurs à partager.\n\nQue 2027 nous donne encore plus d’occasions de nous retrouver !';
  const vierge = (message=messageInitial) => ({prenom:'', message, signature:'', photo:''});
  const cleLocale = 'minuit-2027:brouillon:1';
  const editeur = $('editeur'), lettre = $('lettre');
  const avis = $('avis');
  let carte = vierge(), recue = false, initialisee = false, enEdition = false;
  let adresse = '', erreurLien = '', numero = 0, minuterie, attente;
  const couverture = $('texte').textContent;

  function notifier(texte, duree=4700) {
    const parent = tous('dialog[open]').at(-1) || document.body;
    parent.append(avis);
    avis.textContent = texte;
    avis.hidden = false;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => { avis.hidden = true; }, duree);
  }
  function ouvrirDialogue(d) {
    avis.hidden = true;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }
  for (const d of tous('dialog')) {
    d.querySelector('.fermer').onclick = () => d.close();
    d.addEventListener('click', e => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
    d.addEventListener('close', () => { if (d.contains(avis)) avis.hidden = true; });
  }

  // Préparer l’adresse dès la validation pour que le clic de partage reste un geste utilisateur.
  function preparer(fragment='') {
    const version = ++numero;
    adresse = erreurLien = '';
    const boutons = tous('.copie,.partager');
    boutons.forEach(b => { b.disabled = true; });
    const promesse = fragment ? Promise.resolve(fragment) : Partage.chiffrer(carte);
    promesse.then(code => {
      if (version === numero) adresse = Partage.base()+'#'+code;
    }).catch(err => {
      if (version === numero) erreurLien = err.message;
    }).finally(() => {
      if (version === numero) boutons.forEach(b => { b.disabled = false; });
    });
  }

  function afficher(personnelle) {
    document.body.classList.toggle('creee',personnelle);
    $('personnaliser').querySelector('span').textContent = recue ? 'Créer ma carte' : personnelle ? 'Modifier' : 'Personnaliser';
    $('modifier').querySelector('span').textContent = recue ? 'Créer ma carte' : 'Modifier';
    $('ajouter').hidden = personnelle;
    document.querySelector('main .copie').hidden = !personnelle;
    $('suite').hidden = !personnelle;
    for (const id of ['photo','portrait-lettre']) {
      const portrait = $(id);
      portrait.hidden = !carte.photo;
      if (carte.photo) portrait.src = carte.photo;
      else portrait.removeAttribute('src');
    }
    $('lune-lettre').hidden = !!carte.photo;
    for (const [id,texte] of Object.entries({
      nom:carte.prenom, pour:carte.prenom, texte:personnelle ? carte.message : couverture,
      souhait:carte.message, signe:carte.signature, de:carte.signature
    })) {
      $(id).textContent = texte;
      $(id).hidden = !texte;
    }
    window.scrollTo(0,0);
  }

  const compteur = () => { $('compteur').textContent = $('message').value.length+' / 300'; };
  function lireFormulaire() {
    return {
      prenom:$('prenom').value, message:$('message').value,
      signature:$('signature').value, photo:Portrait.lire()
    };
  }
  function sauvegarder() {
    clearTimeout(attente);
    attente = null;
    if (!enEdition) return;
    const brouillon = lireFormulaire();
    try {
      if (JSON.stringify(brouillon) === JSON.stringify(vierge())) localStorage.removeItem(cleLocale);
      else localStorage.setItem(cleLocale,JSON.stringify(brouillon));
    } catch {
      $('sauvegarde').textContent = 'Enregistrement local indisponible. Toute personne ayant le lien complet pourra consulter la carte.';
    }
    return brouillon;
  }
  function programmer() {
    compteur();
    clearTimeout(attente);
    attente = setTimeout(sauvegarder,300);
  }
  function retrouver() {
    try {
      const brouillon = JSON.parse(localStorage.getItem(cleLocale));
      if (Partage.valide(brouillon)) return brouillon;
    } catch { /* Stockage facultatif. */ }
    return vierge();
  }
  function remplir(c) {
    for (const champ of ['prenom','message','signature']) $(champ).value=c[champ];
    compteur();
    Portrait.restaurer(c.photo).catch(()=>notifier('La photo du brouillon est illisible. Choisissez-en une autre.'));
  }
  function modifier(photo=false) {
    if (lettre.open) lettre.close();
    if (!initialisee) {
      // Ne jamais ouvrir le brouillon de l’appareil à la place d’une carte reçue.
      remplir(recue ? vierge(carte.message) : retrouver());
      initialisee = true;
    }
    enEdition = true;
    ouvrirDialogue(editeur);
    if (photo) $('parcourir').focus();
  }
  Portrait.connecter(notifier,programmer);
  $('personnaliser').onclick = $('modifier').onclick = () => modifier();
  $('ajouter').onclick = () => modifier(true);
  $('ouvrir').onclick = () => ouvrirDialogue(lettre);
  $('formulaire').addEventListener('input',programmer);
  editeur.addEventListener('close', () => {
    if (attente) sauvegarder();
    enEdition = false;
  });
  window.addEventListener('pagehide',sauvegarder);
  $('reset').onclick = () => {
    remplir(vierge());
    sauvegarder();
    notifier('Carte réinitialisée.');
  };
  $('formulaire').onsubmit = e => {
    e.preventDefault();
    if ($('voir').disabled) return;
    const b = sauvegarder();
    carte = {prenom:b.prenom.trim(), message:b.message.trim(), signature:b.signature.trim(), photo:b.photo};
    recue = false;
    editeur.close();
    if (location.hash) {
      try { history.pushState(null,'',location.pathname + location.search); } catch { /* Fichier local */ }
    }
    afficher(true);
    preparer();
    $('ouvrir').focus({preventScroll:true});
  };

  function manuel(texte) {
    $('explication').textContent = texte;
    $('adresse').value = adresse;
    ouvrirDialogue($('manuel'));
    $('adresse').focus();
    $('adresse').select();
    $('adresse').setSelectionRange(0,adresse.length);
  }
  $('adresse').onclick = e => e.currentTarget.select();
  function utilisable() {
    if (!adresse) {
      notifier(erreurLien || 'Le lien est en cours de préparation.');
      return false;
    }
    if (adresse.startsWith('file:')) {
      manuel('Ce lien local fonctionne uniquement sur cet appareil. Pour l’envoyer, publiez Minuit sur GitHub Pages et créez le lien depuis le site. Vous pouvez aussi joindre le fichier HTML autonome.');
      return false;
    }
    return true;
  }
  for (const b of tous('.copie')) b.onclick = async () => {
    if (!utilisable()) return;
    try {
      await navigator.clipboard.writeText(adresse);
      notifier('Lien copié avec succès ! Vous pouvez maintenant l’envoyer à votre proche.'+
        (adresse.length>2000 ? ' Si le lien est tronqué, joignez le fichier HTML.' : ''),6000);
    } catch {
      manuel('La copie automatique est indisponible. Copiez le lien sélectionné avec le menu de votre appareil.');
    }
  };
  for (const b of tous('.partager')) b.onclick = async () => {
    if (!utilisable()) return;
    const infos = {title:'Bonne année 2027 · Minuit',url:adresse};
    try {
      if (!navigator.share || (navigator.canShare && !navigator.canShare(infos))) {
        manuel('Le partage direct est indisponible ici. Copiez le lien pour l’envoyer dans votre messagerie.');
        return;
      }
      await navigator.share(infos);
    } catch (err) {
      if (err.name !== 'AbortError') manuel('Partage impossible. Copiez le lien sélectionné pour l’envoyer.');
    }
  };
  for (const b of tous('.telecharger')) b.onclick = () => {
    if ($('manuel').open) $('manuel').close();
    ouvrirDialogue($('formats'));
  };
  for (const format of ['png','html']) $(format).onclick = async () => {
    const b = $(format);
    b.disabled = true;
    try {
      if (format==='png') await Partage.exporterPNG(carte);
      else await Partage.exporterHTML(carte);
      $('formats').close();
    } catch (err) {
      notifier('Téléchargement impossible. '+err.message);
    } finally { b.disabled = false; }
  };

  const son = $('son'), piste = $('piste');
  piste.volume = .52;
  function actualiserSon() {
    const nom = piste.paused ? 'Activer la musique' : 'Désactiver la musique';
    son.setAttribute('aria-label',nom);
    son.title=nom;
    son.setAttribute('aria-pressed', String(!piste.paused));
  }
  let delaiAudio;
  const indisponible = () => {
    clearTimeout(delaiAudio);
    piste.pause();
    actualiserSon();
    notifier('La musique ne peut pas être lue dans ce navigateur. Essayez d’ouvrir la carte dans un autre navigateur.');
  };
  piste.onplay = actualiserSon;
  piste.onpause = piste.onplaying = () => { clearTimeout(delaiAudio); actualiserSon(); };
  son.onclick = async () => {
    if (!piste.paused) { piste.pause(); return; }
    delaiAudio = setTimeout(() => {
      if (!piste.paused && piste.readyState < 2) indisponible();
    }, 8000);
    try { await piste.play(); }
    catch (erreur) { if (erreur.name !== 'AbortError') indisponible(); }
  };

  // Grain fixe de la dorure. L’image est générée une seule fois.
  function dorure() {
    const grain = document.createElement('canvas');
    grain.width = grain.height = 144;
    const ctx = grain.getContext('2d');
    const texture = ctx.createImageData(144,144);
    for(let i=0;i<texture.data.length;i+=4) {
      const clair = Math.random()>.51;
      texture.data.set(clair ? [255,255,237,Math.random()*89] : [129,67,8,Math.random()*48],i);
    }
    ctx.putImageData(texture,0,0);
    document.querySelector('.or').style.setProperty('--poudre','url('+grain.toDataURL()+')');
  }
  function hiver() {
    const canvas = $('neige'), ctx = canvas.getContext('2d');
    const reduire = matchMedia('(prefers-reduced-motion: reduce)');
    let w,h,flocons=[],trame,dernier=0;
    function dimensionner() {
      w=innerWidth; h=innerHeight;
      const ratio = Math.min(devicePixelRatio||1,1.5);
      canvas.width = w*ratio; canvas.height = h*ratio;
      ctx.setTransform(ratio,0,0,ratio,0,0);
      flocons = Array.from({length: Math.min(148,Math.floor(w*h/9500)+33)},(_,i)=>({
        x: Math.random()*w, y: Math.random()*h, r:.45+Math.random()**2*1.8,
        v:9+Math.random()*24, phase:Math.random()*6.28, or:i%6===0
      }));
    }
    function animer(t) {
      trame = requestAnimationFrame(animer);
      if (t-dernier<32) return;
      const dt = Math.min(.08,(t-dernier)/1000);
      dernier=t;
      ctx.clearRect(0,0,w,h);
      for(const f of flocons) {
        f.y = (f.y+dt*f.v*(f.or ? .16 : 1))%h;
        f.x = (w+f.x+dt*(4+9*Math.sin(t*.0006+f.phase)))%w;
        ctx.fillStyle = f.or ? '#ffda92' : '#fff';
        ctx.globalAlpha=(.48+.28*Math.sin(t*.0015+f.phase))*(Math.abs(w/2-f.x)<w*.21 ? .55 : 1);
        ctx.beginPath();
        ctx.arc(f.x,f.y,f.r,0,Math.PI*2);
        ctx.fill();
        if (f.or) {
          ctx.globalAlpha*=.16;
          ctx.beginPath();ctx.arc(f.x,f.y,f.r*3,0,Math.PI*2);ctx.fill();
        }
      }
    }
    function reprendre() {
      cancelAnimationFrame(trame);
      if (!reduire.matches && !document.hidden) trame=requestAnimationFrame(animer);
      else ctx.clearRect(0,0,w,h);
    }
    dimensionner();
    window.addEventListener('resize',dimensionner);
    document.addEventListener('visibilitychange',reprendre);
    reduire.addEventListener?.('change',reprendre);
    reprendre();
  }

  async function demarrer() {
    const fragment = location.hash.slice(1);
    if (fragment || Partage.joint || location.href.endsWith('#')) {
      try {
        carte = await Partage.dechiffrer(fragment || Partage.joint,!fragment);
        recue = true;
      } catch {
        notifier(window.crypto?.subtle ?
          'Cette carte est incomplète ou son lien est invalide. Demandez à votre proche de renvoyer le lien entier, y compris la partie après le #.' :
          'Pour ouvrir cette carte chiffrée, utilisez un navigateur récent en HTTPS.',9500);
      }
    }
    afficher(recue);
    preparer(recue ? fragment : '');
  }
  window.addEventListener('hashchange', () => location.reload());
  dorure();
  hiver();
  demarrer();
})();