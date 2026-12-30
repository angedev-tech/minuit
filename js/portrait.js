'use strict';

const Portrait = (() => {
  const cadre = document.getElementById('cadre');
  const ctx = cadre.getContext('2d', { alpha: false });
  const taille = cadre.width;
  const zoom = document.getElementById('zoom');
  const fichier = document.getElementById('fichier');
  const choisir = document.getElementById('choisir');
  const parcourir = document.getElementById('parcourir');
  const supprimer = document.getElementById('supprimer');
  const conseil = document.getElementById('conseil');
  let image, x = 0, y = 0, prise, generation = 0;
  let notifier, enregistrer;
  const borne = (n, min, max) => Math.min(max, Math.max(min, n));

  function charger(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Photo illisible. Essayez une image JPEG, PNG ou WebP.'));
      img.src = src;
    });
  }

  function dessiner() {
    if (!image) return;
    const facteur = taille * Number(zoom.value) / Math.min(image.width, image.height);
    const w = image.width * facteur, h = image.height * facteur;
    x = borne(x, (taille - w) / 2, (w - taille) / 2);
    y = borne(y, (taille - h) / 2, (h - taille) / 2);
    ctx.fillStyle = '#0a1c3f';
    ctx.fillRect(0, 0, taille, taille);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (taille-w)/2+x, (taille-h)/2+y, w, h);
  }

  function installer(source) {
    image = source;
    prise = null;
    x = y = 0;
    zoom.value = 1;
    choisir.hidden = !!image;
    supprimer.hidden = cadre.hidden = document.getElementById('reglage').hidden = !image;
    parcourir.textContent = image ? 'Changer' : 'Ajouter une photo';
    conseil.textContent = image ? 'Faites glisser la photo pour la centrer.' : 'Choisissez une photo sur votre appareil.';
    ctx.clearRect(0, 0, taille, taille);
    dessiner();
  }

  function vider() {
    generation++;
    fichier.value = '';
    installer(null);
    document.getElementById('voir').disabled = false;
  }

  async function restaurer(src) {
    vider();
    const id = generation;
    if (src) {
      const bouton = document.getElementById('voir');
      bouton.disabled = true;
      try {
        const img = await charger(src);
        if (id === generation) installer(img);
      } finally {
        if (id === generation) bouton.disabled = false;
      }
    }
  }

  async function importer() {
    const file = fichier.files[0];
    fichier.value = '';
    if (!file) return;
    const id = ++generation;
    const bouton = document.getElementById('voir');
    bouton.disabled = true;
    let url;
    try {
      if (file.type && (!file.type.startsWith('image/') || /svg/i.test(file.type))) {
        throw new Error('Sélectionnez une photo au format JPEG, PNG, WebP ou un autre format photo reconnu.');
      }
      if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('Choisissez une photo non vide de 25 Mo maximum.');
      const debut = await file.slice(0, 1024).text();
      if (/<svg\b|<html\b|<!doctype/i.test(debut)) throw new Error('Ce fichier ne correspond pas à une photo.');
      url = URL.createObjectURL(file);
      const img = await charger(url);
      if (generation !== id) return;
      const w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h || w * h > 65000000) throw new Error('Cette image est trop grande. Choisissez une photo de moins de 65 mégapixels.');
      // Ne garder qu’une copie en mémoire, aplatie et sans les métadonnées du fichier.
      const source = document.createElement('canvas');
      const echelle = Math.min(1, 2048 / Math.max(w,h));
      source.width = Math.max(1,Math.round(w * echelle));
      source.height = Math.max(1,Math.round(h * echelle));
      const c = source.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, source.width, source.height);
      installer(source);
      enregistrer();
    } catch (err) {
      if (id === generation) notifier(err.message);
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (id === generation) bouton.disabled = false;
    }
  }

  function connecter(alerte, changement) {
    notifier = alerte;
    enregistrer = changement;
    choisir.onclick = parcourir.onclick = () => fichier.click();
    supprimer.onclick = () => { vider(); enregistrer(); choisir.focus(); };
    fichier.onchange = importer;
    zoom.oninput = () => { dessiner(); enregistrer(); };
    function saisir(e) {
      if (e.isPrimary === false || e.button !== 0 || prise) return;
      if (e.pointerId != null) cadre.setPointerCapture(e.pointerId);
      prise = { id: e.pointerId, dx: e.clientX, dy: e.clientY, x, y };
    }
    function deplacer(e) {
      if (!prise || prise.id !== e.pointerId) return;
      const facteur = taille / (cadre.clientWidth - 8);
      x = prise.x + (e.clientX - prise.dx)*facteur;
      y = prise.y + (e.clientY - prise.dy)*facteur;
      dessiner();
    }
    function relacher() {
      if (!prise) return;
      prise = null;
      enregistrer();
    }
    cadre.onpointerdown = saisir;
    cadre.onpointermove = deplacer;
    cadre.onlostpointercapture = relacher;
    // Certains environnements hybrides envoient uniquement les événements de souris.
    cadre.onmousedown = saisir;
    window.addEventListener('mousemove', deplacer);
    window.addEventListener('mouseup', relacher);
    window.addEventListener('blur', relacher);
    cadre.onkeydown = e => {
      const pas = e.shiftKey ? 40 : 10;
      if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      x += e.key === 'ArrowLeft' ? -pas : e.key === 'ArrowRight' ? pas : 0;
      y += e.key === 'ArrowUp' ? -pas : e.key === 'ArrowDown' ? pas : 0;
      dessiner();
      enregistrer();
    };
  }

  let format;
  function convertir(canvas, qualite) {
    if (!format) {
      const test = document.createElement('canvas');
      test.width = test.height = 1;
      format = test.toDataURL('image/webp').startsWith('data:image/webp;') ? 'image/webp' : 'image/jpeg';
    }
    return canvas.toDataURL(format, qualite);
  }

  function lire() {
    if (!image) return '';
    // Les coins masqués par le médaillon ne quittent jamais le navigateur.
    const copie = document.createElement('canvas');
    copie.width = copie.height = taille;
    const c = copie.getContext('2d');
    c.fillStyle = '#0a1c3f';
    c.fillRect(0, 0, taille, taille);
    c.beginPath();
    c.arc(taille/2, taille/2, taille/2, 0, 2*Math.PI);
    c.clip();
    c.drawImage(cadre, 0, 0);
    return convertir(copie, .9);
  }

  async function reduire(src, cible) {
    if (!src || src.length * .75 <= cible) return src;
    const img = await charger(src);
    const canvas = document.createElement('canvas');
    let resultat = src;
    // Taille adaptative, selon la richesse des détails et la place laissée par le message.
    for (const n of [320,256,224,192,152,128,108,92,80,68,56]) {
      canvas.width = canvas.height = n;
      const c = canvas.getContext('2d');
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, n, n);
      for (const q of [.72,.53,.37,.25]) {
        const data = convertir(canvas,q);
        if (data.length < resultat.length) resultat = data;
        if ((data.length - 23) * .75 <= cible) return data;
      }
      await new Promise(resolve => setTimeout(resolve,0));
    }
    return resultat;
  }

  return { connecter, restaurer, vider, lire, reduire, charger };
})();