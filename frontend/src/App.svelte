<script>
  import { onMount } from 'svelte';
  import L from 'leaflet';
  import 'leaflet/dist/leaflet.css';

  let map;
  let markers = {};
  let gigs = [];
  
  // User Identity
  let myUserId = localStorage.getItem('gig_user_id');
  if (!myUserId) {
      myUserId = 'user_' + Math.random().toString(36).substr(2, 9);
      localStorage.setItem('gig_user_id', myUserId);
  }

  // Inputs
  let searchQuery = '';
  let isSearching = false;
  let title = '';
  let price = '';
  let contact = '';          
  let category = 'General';
  let lat = 40.7128; 
  let lng = -74.0060;

  const API_URL = 'http://localhost:3000';

  // Category Icons
  const catIcons = {
      'General': '📍',
      'Tech': '💻',
      'Labor': '🛠️',
      'Delivery': '🚚'
  };

  onMount(async () => {
    initMap();
    await fetchGigs();
  });

  function initMap() {
    map = L.map('map', { zoomControl: false }).setView([lat, lng], 13);
    
    // Cleaner Map Style (CartoDB Voyager)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, attribution: '© CartoDB'
    }).addTo(map);

    // Reposition Zoom Control to right
    L.control.zoom({ position: 'topright' }).addTo(map);

    map.on('click', (e) => {
      lat = parseFloat(e.latlng.lat.toFixed(4));
      lng = parseFloat(e.latlng.lng.toFixed(4));
      
      // Custom Pulse Icon for selection
      const pulseIcon = L.divIcon({
          className: 'pulse-icon',
          html: '<div class="pulse"></div>',
          iconSize: [20, 20]
      });

      L.popup()
        .setLatLng(e.latlng)
        .setContent("<b>📍 Location Selected</b>")
        .openOn(map);
    });
  }

  async function searchLocation() {
    if(!searchQuery) return;
    isSearching = true;

    try {
      const url = `${API_URL}/search?q=${encodeURIComponent(searchQuery)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Backend search failed");
      const data = await res.json();

      if(data && data.length > 0) {
        const place = data[0];
        const newLat = parseFloat(place.lat);
        const newLng = parseFloat(place.lon);

        map.flyTo([newLat, newLng], 14);
        lat = newLat.toFixed(4);
        lng = newLng.toFixed(4);

        L.popup().setLatLng([newLat, newLng]).setContent(`<b>Found:</b> ${place.display_name}`).openOn(map);
      } else {
        alert("Location not found!");
      }
    } catch (e) { console.error(e); } 
    finally { isSearching = false; }
  }

  async function fetchGigs() {
    try {
      const res = await fetch(`${API_URL}/gigs/nearby`);
      if(res.ok) {
          gigs = await res.json();
          updateMapMarkers();
      }
    } catch (err) { console.error(err); }
  }

  async function deployGig() {
    if(!title || !price || !contact) return alert("Please fill Title, Price, and Contact!");
    
    const payload = { 
        title, price: parseFloat(price), lat: parseFloat(lat), lng: parseFloat(lng),
        contact, category, owner_id: myUserId 
    };

    try {
      const res = await fetch(`${API_URL}/gigs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("Save failed");
      
      title = ''; price = ''; contact = ''; 
      await fetchGigs(); 
    } catch (err) { alert("Error: " + err.message); }
  }

  async function deleteGig(id) {
    if(!confirm("Permanently DELETE this gig?")) return;
    await fetch(`${API_URL}/gigs/${id}`, { method: 'DELETE' });
    gigs = gigs.filter(g => g.id !== id);
    updateMapMarkers();
  }

  async function markDone(id) {
    await fetch(`${API_URL}/gigs/${id}/done`, { method: 'PATCH' });
    gigs = gigs.filter(g => g.id !== id);
    updateMapMarkers();
  }

  function getWhatsAppLink(rawPhone, gigTitle) {
      const cleanNum = rawPhone.replace(/\D/g, ''); 
      const message = `Hi! I saw your gig "${gigTitle}" on Gig Radar and I'm interested.`;
      return `https://web.whatsapp.com/send?phone=${cleanNum}&text=${encodeURIComponent(message)}`;
  }

  function updateMapMarkers() {
    Object.values(markers).forEach(m => map.removeLayer(m));
    markers = {};

    gigs.forEach(gig => {
      if (!gig.lat || !gig.lng) return;
      
      const isMine = gig.owner_id === myUserId;
      const emoji = catIcons[gig.category] || '📍';
      
      // CUSTOM EMOJI MARKER
      const customIcon = L.divIcon({
          className: 'custom-map-marker',
          html: `<div style="background:${isMine ? '#3b82f6' : '#fff'}; border:2px solid #3b82f6; border-radius:50%; width:35px; height:35px; display:flex; align-items:center; justify-content:center; font-size:18px; box-shadow:0 4px 6px rgba(0,0,0,0.2);">${emoji}</div>`,
          iconSize: [35, 35],
          iconAnchor: [17, 35]
      });

      const marker = L.marker([gig.lat, gig.lng], { icon: customIcon }).addTo(map);
      
      let popupContent = `
        <div style="text-align:center; min-width:160px; font-family:'Inter', sans-serif;">
            <b style="font-size:1.1em; display:block; margin-bottom:4px;">${gig.title}</b>
            <span style="background:#f3f4f6; padding:2px 8px; border-radius:10px; font-size:0.8em; color:#666;">${gig.category}</span>
            <div style="margin:10px 0; font-weight:bold; font-size:1.2em; color:#10b981;">$${gig.price}</div>
            ${isMine 
                ? `<button id="del-${gig.id}" style="background:#fee2e2; color:#ef4444; border:none; padding:6px 12px; border-radius:6px; cursor:pointer; font-weight:600;">🗑 Delete</button>` 
                : `<a href="${getWhatsAppLink(gig.contact, gig.title)}" target="_blank" style="background:#25D366; color:white; padding:8px 16px; text-decoration:none; border-radius:20px; font-weight:bold; display:inline-block;">💬 WhatsApp</a>`
            }
        </div>
      `;
      
      marker.bindPopup(popupContent);
      marker.on('popupopen', () => {
          const btnDel = document.getElementById(`del-${gig.id}`);
          if(btnDel) btnDel.onclick = () => deleteGig(gig.id);
      });
      markers[gig.id] = marker;
    });
  }
</script>

<svelte:head>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
</svelte:head>

<main id="app">
  <div class="sidebar">
    <div class="header">
        <h2>📡 Gig Radar</h2>
    </div>
    
    <div class="search-box">
      <input bind:value={searchQuery} on:keydown={(e)=>e.key==='Enter'&&searchLocation()} placeholder="Find a city..." />
      <button on:click={searchLocation}>🔍</button>
    </div>

    <div class="create-card">
        <h3>Post a New Gig</h3>
        <input bind:value={title} placeholder="What do you need? (e.g. Move Sofa)" />
        <div class="row">
            <input type="number" bind:value={price} placeholder="Price ($)" />
            <select bind:value={category}>
                <option>General</option>
                <option>Tech</option>
                <option>Labor</option>
                <option>Delivery</option>
            </select>
        </div>
        <input bind:value={contact} placeholder="WhatsApp Number" />
        <button class="deploy-btn" on:click={deployGig}>Publish Gig 🚀</button>
    </div>
    
    <div class="list-header">
        <h3>Nearby Gigs <span class="badge">{gigs.length}</span></h3>
    </div>

    <div class="gig-list">
        {#each gigs as gig (gig.id)}
            <div class="gig-card {gig.owner_id === myUserId ? 'my-gig' : ''}">
                <div class="card-icon">{catIcons[gig.category] || '📍'}</div>
                <div class="card-content">
                    <div class="card-top">
                        <b>{gig.title}</b>
                        <span class="price-tag">${gig.price}</span>
                    </div>
                    <small>{gig.category}</small>
                </div>
                
                <div class="card-actions">
                    {#if gig.owner_id === myUserId}
                        <button class="icon-btn delete" on:click={() => deleteGig(gig.id)}>🗑</button>
                    {:else}
                        <a href="{getWhatsAppLink(gig.contact, gig.title)}" target="_blank" class="chat-btn">💬</a>
                    {/if}
                </div>
            </div>
        {/each}
    </div>
  </div>

  <div id="map" class="map-container"></div>
</main>

<style>
  :global(body) { margin:0; padding:0; font-family:'Inter', sans-serif; overflow:hidden; background:#f9fafb; color:#1f2937; }
  
  #app { display:flex; height:100vh; width:100vw; }
  
  /* Sidebar Styling */
  .sidebar { 
      width:400px; min-width:400px; 
      background:#ffffff; 
      display:flex; flex-direction:column; 
      padding:24px; 
      box-shadow:4px 0 24px rgba(0,0,0,0.05); 
      z-index:999; 
  }

  .header h2 { margin:0 0 20px 0; color:#111827; font-weight:800; letter-spacing:-0.5px; }

  /* Inputs */
  input, select { 
      width:100%; padding:12px; margin-bottom:10px; 
      border:1px solid #e5e7eb; border-radius:8px; 
      font-size:14px; background:#f9fafb; transition:all 0.2s;
      box-sizing:border-box;
  }
  input:focus, select:focus { outline:none; border-color:#3b82f6; background:#fff; box-shadow:0 0 0 3px rgba(59,130,246,0.1); }
  
  .search-box { display:flex; gap:8px; margin-bottom:24px; }
  .search-box button { background:#f3f4f6; border:none; border-radius:8px; padding:0 15px; cursor:pointer; font-size:1.2em; }
  
  /* Create Card */
  .create-card { background:#f3f4f6; padding:16px; border-radius:12px; margin-bottom:24px; border:1px solid #e5e7eb; }
  .create-card h3 { margin:0 0 12px 0; font-size:14px; color:#4b5563; text-transform:uppercase; letter-spacing:1px; }
  .row { display:flex; gap:10px; }
  
  .deploy-btn { 
      width:100%; padding:12px; 
      background:#111827; color:#fff; 
      border:none; border-radius:8px; 
      font-weight:600; cursor:pointer; 
      transition:transform 0.1s; 
  }
  .deploy-btn:hover { transform:translateY(-1px); box-shadow:0 4px 12px rgba(0,0,0,0.1); }
  .deploy-btn:active { transform:translateY(0); }

  /* List */
  .list-header { display:flex; align-items:center; margin-bottom:12px; }
  .list-header h3 { margin:0; font-size:16px; font-weight:700; }
  .badge { background:#e5e7eb; padding:2px 8px; border-radius:12px; font-size:12px; margin-left:8px; }

  .gig-list { flex-grow:1; overflow-y:auto; padding-right:5px; }
  
  /* Gig Card */
  .gig-card { 
      background:white; padding:16px; margin-bottom:12px; 
      border-radius:12px; border:1px solid #f3f4f6;
      display:flex; align-items:center; gap:12px;
      transition:all 0.2s; box-shadow:0 1px 2px rgba(0,0,0,0.05);
  }
  .gig-card:hover { transform:translateY(-2px); box-shadow:0 4px 12px rgba(0,0,0,0.08); border-color:#e5e7eb; }
  
  /* Highlight my own gigs */
  .my-gig { border-left:4px solid #3b82f6; }

  .card-icon { font-size:24px; background:#f9fafb; width:40px; height:40px; display:flex; align-items:center; justify-content:center; border-radius:8px; }
  .card-content { flex-grow:1; }
  .card-top { display:flex; justify-content:space-between; align-items:center; }
  .card-top b { font-size:15px; color:#1f2937; }
  .price-tag { color:#10b981; font-weight:700; background:#ecfdf5; padding:2px 6px; border-radius:4px; font-size:13px; }
  small { color:#6b7280; font-size:13px; }

  /* Actions */
  .card-actions button, .card-actions a { border:none; cursor:pointer; transition:opacity 0.2s; }
  .delete { background:transparent; font-size:18px; color:#ef4444; padding:5px; }
  .delete:hover { background:#fee2e2; border-radius:4px; }
  .chat-btn { text-decoration:none; font-size:18px; filter:grayscale(100%); opacity:0.5; }
  .chat-btn:hover { filter:grayscale(0); opacity:1; transform:scale(1.1); }

  .map-container { flex-grow:1; height:100%; }
</style>