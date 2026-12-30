'use strict';

// Format Minuit 1 : clé AES-256 (32 octets), nonce (12), données authentifiées.
// La partie chiffrée est formée d’un en-tête JSON de longueur préfixée et du portrait binaire.
const Partage = (() => {
  const metaCarte = document.querySelector('meta[name="carte-minuit"]');
  const metaSite = document.querySelector('meta[name="site-minuit"]');
  const joint = metaCarte.content;
  const site = metaSite.content;
  metaCarte.content = metaSite.content = '';
  // Capturer le gabarit vierge avant toute insertion de données ou de styles dynamiques.
  const original = document.querySelector('link[rel=stylesheet],script[src]') ? null :
    '<!doctype html>\n' + document.documentElement.outerHTML;
  const utf8 = new TextEncoder();
  const texte = new TextDecoder('utf-8', {fatal:true});
  const PREFIXE = 'm1.';
  const limites = [48,300,80];

  function octets(data) {
    return Uint8Array.from(atob(data), lettre => lettre.charCodeAt(0));
  }
  function b64(bytes) {
    let chaine = '';
    for (let i=0; i<bytes.length; i+=8192) chaine += String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(chaine);
  }
  function encoder(bytes) {
    return b64(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function decoder(s) {
    const bytes = octets(s.replace(/-/g,'+').replace(/_/g,'/'));
    if (encoder(bytes) !== s) throw new Error('Encodage incomplet');
    return bytes;
  }
  function base() {
    const courant = new URL(location.href);
    courant.hash = '';
    courant.search = '';
    // Une carte HTML téléchargée depuis un site conserve son adresse publique d’origine.
    if (courant.protocol === 'file:' && site) {
      try {
        const url = new URL(texte.decode(decoder(site)));
        if (url.protocol === 'https:' && !url.username && !url.password) return url.origin + url.pathname;
      } catch { /* L’adresse locale reste utilisable pour les essais. */ }
    }
    return courant.href;
  }
  function verifierTextes(tableau) {
    return Array.isArray(tableau) && tableau.length === 3 &&
      tableau.every((val,i) => typeof val === 'string' && val.length <= limites[i]);
  }
  function valide(carte) {
    return carte && verifierTextes([carte.prenom,carte.message,carte.signature]) &&
      typeof carte.photo === 'string' && carte.photo.length <= 600000 &&
      (!carte.photo || /^data:image\/(webp|jpeg);base64,[a-z0-9+/]+=*$/i.test(carte.photo));
  }
  function verifierCrypto() {
    if (!window.crypto?.subtle) throw new Error('Le chiffrement nécessite un navigateur récent et une adresse HTTPS. Vous pouvez aussi ouvrir le fichier HTML autonome.');
  }
  async function chiffrer(carte, compact = true) {
    verifierCrypto();
    if (!valide(carte)) throw new Error('Cette carte contient des données non valides.');
    const entete = utf8.encode(JSON.stringify([carte.prenom,carte.message,carte.signature]));
    const budget = Math.max(2200, Math.min(12000, Math.floor((24000 - base().length)*.75) - entete.length - 68));
    const src = compact ? await Portrait.reduire(carte.photo,budget) : carte.photo;
    const photo = src ? octets(src.split(',')[1]) : new Uint8Array();
    const contenu = new Uint8Array(2 + entete.length + photo.length);
    new DataView(contenu.buffer).setUint16(0,entete.length);
    contenu.set(entete,2);
    contenu.set(photo,2+entete.length);
    const cle = await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const chiffre = await crypto.subtle.encrypt({name:'AES-GCM',iv},cle,contenu);
    const paquet = new Uint8Array(44+chiffre.byteLength);
    paquet.set(new Uint8Array(await crypto.subtle.exportKey('raw',cle)));
    paquet.set(iv,32);
    paquet.set(new Uint8Array(chiffre),44);
    return PREFIXE + encoder(paquet);
  }

  async function dechiffrer(fragment, fichier = false) {
    verifierCrypto();
    if (fragment.length > (fichier ? 610000 : 24000) || !/^m1\.[a-z0-9_-]{90,}$/i.test(fragment) ||
        !fragment.startsWith(PREFIXE)) throw new Error('Format inconnu');
    const data = decoder(fragment.slice(PREFIXE.length));
    const cle = await crypto.subtle.importKey('raw',data.slice(0,32),'AES-GCM',false,['decrypt']);
    const clair = await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(32,44)},cle,data.slice(44));
    const taille = new DataView(clair).getUint16(0);
    if (taille > 4096 || taille + 2 > clair.byteLength) throw new Error('En-tête incorrect');
    const valeurs = JSON.parse(texte.decode(new Uint8Array(clair,2,taille)));
    if (!verifierTextes(valeurs)) throw new Error('Message incorrect');
    const [prenom,message,signature] = valeurs;
    const image = new Uint8Array(clair,2+taille);
    let photo = '';
    if (image.length) {
      const tag = String.fromCharCode(...image.subarray(0,12));
      const webp = tag.startsWith('RIFF') && tag.endsWith('WEBP');
      const jpeg = image[0] === 255 && image[1] === 216 && image[2] === 255;
      if (!webp && !jpeg) throw new Error('Format de photo incorrect');
      photo = 'data:image/' + (webp?'webp':'jpeg') + ';base64,' + b64(image);
      const img = await Portrait.charger(photo);
      if (img.naturalWidth !== img.naturalHeight || img.naturalWidth > 512) throw new Error('Taille de photo incorrecte');
    }
    return {prenom,message,signature,photo};
  }

  function telecharger(blob,nom) {
    const a = document.createElement('a');
    a.download = nom;
    a.href = URL.createObjectURL(blob);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href),60000);
  }
  let gabarit;
  async function autonome() {
    if (original) return original;
    // En mode sources, même en file://, le navigateur peut lire ce script local sans fetch.
    if (!gabarit) gabarit = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = '_site/mode-local.js';
      script.onload = () => { script.remove(); resolve(window.gabaritMinuit); };
      script.onerror = () => {
        gabarit = null;
        reject(new Error('Le gabarit manque. Relancez node construire.mjs dans le projet.'));
      };
      document.head.append(script);
    });
    return gabarit;
  }
  async function exporterHTML(carte) {
    const modele = await autonome();
    const code = await chiffrer(carte,false);
    const adresse = base().startsWith('https://') ? encoder(utf8.encode(base())) : '';
    const html = modele.replace('name="carte-minuit" content=""','name="carte-minuit" content="'+code+'"')
      .replace('name="site-minuit" content=""','name="site-minuit" content="'+adresse+'"');
    if (!html.includes('content="'+code+'"')) throw new Error('La carte n’a pas pu être intégrée.');
    telecharger(new Blob([html],{type:'text/html;charset=utf-8'}),'Minuit-2027.html');
  }

  // Le PNG utilise l’illustration verticale dans les deux orientations de l’écran.
  async function decor() {
    const source = document.querySelector('#paris source').getAttribute('srcset');
    if (original || location.protocol !== 'file:') return Portrait.charger(source);
    const html = await autonome();
    const src = html.match(/srcset="(data:image\/webp;base64,[^"]+)"/);
    return Portrait.charger(src[1]);
  }

  function lignes(ctx, contenu, largeur) {
    const resultat = [];
    if (!contenu) return resultat;
    const seg = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('fr',{granularity:'grapheme'}) : null;
    for (const paragraphe of contenu.split('\n')) {
      let ligne = '';
      for (const mot of paragraphe.trim().split(/\s+/)) {
        const essai = ligne ? ligne+' '+mot : mot;
        if (ctx.measureText(essai).width <= largeur) { ligne=essai; continue; }
        if (ligne) resultat.push(ligne);
        ligne = '';
        const lettres = seg ? Array.from(seg.segment(mot), s=>s.segment) : Array.from(mot);
        for (const l of lettres) {
          if (ligne && ctx.measureText(ligne+l).width > largeur) {
            resultat.push(ligne);
            ligne = '';
          }
          ligne += l;
        }
      }
      resultat.push(ligne);
    }
    return resultat;
  }

  async function exporterPNG(carte) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    const plume = '"Great Vibes", cursive';
    const roman = '"Cormorant Garamond", serif';
    const chiffres = '"Bodoni Moda", serif';
    const [fond,photo] = await Promise.all([decor(),carte.photo ? Portrait.charger(carte.photo) : null,
      ...[plume,roman,chiffres].map(p=>document.fonts.load('64px '+p))]);
    ctx.drawImage(fond,0,0,1080,1920);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const ombre = ctx.createRadialGradient(540,780,100,540,780,850);
    ombre.addColorStop(0,'#00102bbd');
    ombre.addColorStop(1,'#00102b00');
    ctx.fillStyle = ombre;
    ctx.fillRect(0,0,1080,1920);
    const voile = ctx.createRadialGradient(540,1110,245,540,1110,590);
    voile.addColorStop(0,'#02143810');
    voile.addColorStop(.52,'#02143877');
    voile.addColorStop(1,'#02143800');
    ctx.fillStyle = voile;
    ctx.fillRect(0,0,1080,1920);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const or = '#ffda92', creme = '#fff6e0';
    // Ajustement commun des blocs. Les sauts de ligne restent en place sauf cas extrêmes.
    function composer(facteur, compact) {
      const blocs = [];
      let y = 0;
      function bloc(t,police,taille,inter,avant,couleur,largeur=900) {
        if (!t) return;
        const px = Math.floor(taille*facteur);
        const font = px+'px '+police;
        ctx.font = font;
        const texte = compact ? t.replace(/\s+/g,' ') : t;
        const lignesBloc = lignes(ctx,texte,largeur);
        y += avant*facteur;
        for (const ligne of lignesBloc) {
          blocs.push({ligne,font,px,y:y+inter*px/2,couleur,largeur});
          y += inter*px;
        }
      }
      bloc('Bonne année',plume,143,1.24,0,creme,960);
      bloc('2027',chiffres,222,1.12,-12,'metal');
      const filet = y+34*facteur;
      y += 66*facteur;
      bloc(carte.prenom,plume,95,1.27,8,or,840);
      bloc(carte.message,roman,57,1.2,18,creme,875);
      bloc(carte.signature,plume,72,1.32,34,or,845);
      return {blocs,hauteur:y,filet};
    }
    let facteur=1, mise;
    const reserve = photo ? 262 : 0;
    do {
      mise = composer(facteur,facteur < .66);
      facteur -= .025;
    } while (mise.hauteur > 1360-reserve && facteur > .25);
    let haut = 84 + (1360-mise.hauteur-reserve)*.45;
    if (photo) {
      const cy = haut + 110;
      ctx.save();
      ctx.shadowBlur=32; ctx.shadowColor='#ffc56087';
      ctx.strokeStyle=or;
      for (const n of [108,117]) {
        ctx.lineWidth=n===108?5:2;
        ctx.beginPath(); ctx.arc(540,cy,n,0,Math.PI*2); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(540,cy,105,0,Math.PI*2); ctx.clip();
      ctx.drawImage(photo,435,cy-105,210,210);
      ctx.restore();
      haut += reserve;
    }
    ctx.fillStyle=or;
    ctx.fillRect(410,haut+mise.filet,106,2);
    ctx.fillRect(564,haut+mise.filet,106,2);
    ctx.save();
    ctx.translate(540,haut+mise.filet+1); ctx.rotate(Math.PI/4); ctx.fillRect(-8,-8,16,16);
    ctx.restore();
    ctx.shadowBlur=12; ctx.shadowColor='#010d27'; ctx.shadowOffsetY=3;
    for (const b of mise.blocs) {
      ctx.font = b.font;
      const y = haut+b.y;
      if (b.couleur==='metal') {
        const g = ctx.createLinearGradient(0,y-b.px*.45,0,y+b.px*.45);
        ['#ffcd77','#fff4cc','#e8a94d','#ffeab3','#f2bc5d'].forEach((c,i)=>g.addColorStop(i/4,c));
        ctx.fillStyle=g;
      } else ctx.fillStyle=b.couleur;
      ctx.fillText(b.ligne,540,y,b.largeur);
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('Impossible de créer cette image sur cet appareil.');
    telecharger(blob,'Minuit-2027.png');
  }

  return { joint, base, chiffrer, dechiffrer, valide, exporterPNG, exporterHTML };
})();