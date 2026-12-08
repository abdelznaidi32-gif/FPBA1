// clas IA — chat con cuentas Supabase
const SUPABASE_URL = "https://tkttgqxfowpzumvbmzyp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_uBqrfqqXPjRatfjoVhyp3A_lPBzjrRH";

let supabaseClient = null;
let currentRoom = "General";
let currentUser = null;
let landingChatWindow = null;
let currentChannel = null;
let currentProfile = null;
let displayedMessageIds = new Set();
let chosenAvatar = localStorage.getItem("fpba1_avatar") || "🙂";
let profilePhoto = localStorage.getItem("fpba1_photo") || "";
let profileStatus = "";

const $ = (selector) => document.querySelector(selector);
const messagesEl = $("#messages");
const messageInput = $("#messageInput");
const fileInput = $("#fileInput");
const attachButton = $("#attachButton");
const statusEl = $("#connectionStatus");
const authModal = $("#authModal");
const authMessage = $("#authMessage");
const authEmail = $("#authEmail");
const authPassword = $("#authPassword");
const authUsername = $("#authUsername");
const profileModal = $("#profileModal");
const profileNameInput = $("#profileNameInput");
const profileStatusInput = $("#profileStatusInput");
const profilePreview = $("#profilePreview");

function setStatus(message) {
  statusEl.textContent = message;
}
function showLoginNotice() {
  messagesEl.innerHTML = '<div class="empty-state"><div>🔐</div><strong>Inicia sesión para entrar al chat</strong><p>Crea una cuenta o inicia sesión para leer y enviar mensajes.</p></div>';
}
function showEmpty() {
  messagesEl.innerHTML = '<div class="empty-state"><div>💬</div><strong>¡Empieza la conversación!</strong><p>Envía el primer mensaje de esta sala.</p></div>';
}
function updateNames() {
  const name = currentProfile?.username || currentUser?.user_metadata?.username || "Usuario";
  $("#profileName").textContent = name;
  const avatarValue = currentProfile?.avatar || chosenAvatar || "🙂";
  [$("#avatarLetter"), $(".avatar.tiny")].forEach((el) => {
    if (!el) return;
    el.replaceChildren();
    if (profilePhoto) {
      const img = document.createElement("img");
      img.src = profilePhoto;
      img.alt = "Avatar";
      el.appendChild(img);
    } else {
      el.textContent = avatarValue;
    }
  });
  $(".profile-mini small").textContent = currentProfile?.status || (currentUser ? "Cuenta clas IA" : "Inicia sesión para participar");
}
function setLoggedInUI(user) {
  const loggedIn = !!user;
  $("#openAuth").textContent = loggedIn ? "Mi cuenta / Salir" : "Entrar / Crear cuenta";
  $("#signInButton").hidden = loggedIn;
  $("#signUpButton").hidden = loggedIn;
  $("#signOutButton").hidden = !loggedIn;
  authUsername.hidden = loggedIn;
  const usernameLabel = $('label[for="authUsername"]');
  if (usernameLabel) usernameLabel.hidden = loggedIn;
  messageInput.disabled = !loggedIn;
  $(".composer .send-btn").disabled = !loggedIn;
  $(".composer .attach").disabled = false;
  messageInput.placeholder = loggedIn ? "Escribe un mensaje en #" + currentRoom + "..." : "Inicia sesión para escribir...";
  if (!loggedIn) {
    if (currentChannel) supabaseClient.removeChannel(currentChannel);
    currentChannel = null;
    currentProfile = null;
    displayedMessageIds.clear();
    showLoginNotice();
  }
  updateNames();
}
function openAuth(message = "") {
  authMessage.textContent = message;
  authModal.classList.add("open");
  authModal.setAttribute("aria-hidden", "false");
}
function closeAuth() {
  authModal.classList.remove("open");
  authModal.setAttribute("aria-hidden", "true");
}
function closeProfile() {
  profileModal.classList.remove("open");
  profileModal.setAttribute("aria-hidden", "true");
}
function addMessage(message) {
  if (message.id != null) {
    const key = String(message.id);
    if (displayedMessageIds.has(key)) return;
    displayedMessageIds.add(key);
  }
  const empty = messagesEl.querySelector(".empty-state");
  if (empty) empty.remove();

  const item = document.createElement("article");
  item.className = "message";
  if (message.id != null) item.dataset.messageId = String(message.id);
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  const authorProfile = message.authorProfile || null;
  const isOwnMessage = currentUser && message.user_id === currentUser.id;
  const avatarImage = isOwnMessage ? profilePhoto : "";
  if (avatarImage) {
    const img = document.createElement("img");
    img.src = avatarImage;
    img.alt = "Avatar";
    avatar.appendChild(img);
  } else {
    avatar.textContent = authorProfile?.avatar || (message.username || "?").charAt(0).toUpperCase();
  }

  const body = document.createElement("div");
  const meta = document.createElement("div");
  meta.className = "message-meta";
  meta.textContent = message.username || "Usuario";
  const time = document.createElement("time");
  time.textContent = message.created_at
    ? new Date(message.created_at).toLocaleTimeString("es-ES", {hour:"2-digit", minute:"2-digit"})
    : "ahora";
  meta.appendChild(time);
  if (authorProfile?.status) {
    const status = document.createElement("small");
    status.textContent = " · " + authorProfile.status;
    meta.appendChild(status);
  }
  const text = document.createElement("div");
  text.className = "message-text";
  const mediaMatch = (message.content || "").match(/^MEDIA:(\{.*\})$/s);
  if (mediaMatch) {
    try {
      const media = JSON.parse(mediaMatch[1]);
      if (media.type === "video") {
        const video = document.createElement("video");
        video.src = media.url; video.controls = true; video.preload = "metadata";
        video.className = "chat-media"; text.appendChild(video);
      } else {
        const link = document.createElement("a"); link.href = media.url; link.target = "_blank"; link.rel = "noopener";
        const img = document.createElement("img"); img.src = media.url; img.alt = "Imagen compartida"; img.className = "chat-media";
        link.appendChild(img); text.appendChild(link);
      }
    } catch { text.textContent = "Archivo adjunto"; }
  } else {
    text.textContent = message.content || "";
  }
  body.append(meta, text);
  if (isOwnMessage && message.id != null && currentRoom !== "DJONI AI") {
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-message";
    deleteButton.textContent = "Borrar";
    deleteButton.title = "Borrar tu mensaje";
    deleteButton.addEventListener("click", () => deleteMessage(message.id, item, deleteButton));
    body.appendChild(deleteButton);
  }
  item.append(avatar, body);
  messagesEl.appendChild(item);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
async function deleteMessage(messageId, item, button) {
  if (!currentUser || !messageId) return;
  if (!confirm("¿Quieres borrar este mensaje?")) return;
  button.disabled = true;
  try {
    const {error} = await supabaseClient
      .from("messages")
      .delete()
      .eq("id", messageId)
      .eq("user_id", currentUser.id);
    if (error) throw error;
    item.remove();
    displayedMessageIds.delete(String(messageId));
    if (!messagesEl.querySelector(".message")) showEmpty();
    setStatus("Mensaje borrado");
  } catch (error) {
    console.error("deleteMessage:", error);
    alert("No se pudo borrar el mensaje. Comprueba los permisos de Supabase.");
    button.disabled = false;
  }
}
async function loadMessages() {
  if (!supabaseClient || !currentUser) {
    showLoginNotice();
    return;
  }
  showEmpty();
  setStatus("Cargando mensajes…");
  const {data, error} = await supabaseClient
    .from("messages")
    .select("id,room,username,content,created_at,user_id")
    .eq("room", currentRoom)
    .order("created_at", {ascending:true})
    .limit(100);
  if (error) {
    setStatus("No se pudieron cargar los mensajes");
    console.error("loadMessages:", error);
    messagesEl.innerHTML = '<div class="empty-state"><div>⚠️</div><strong>No se pudieron cargar los mensajes</strong><p>Actualiza la página e inténtalo de nuevo.</p></div>';
    return;
  }

  displayedMessageIds.clear();
  const rows = data || [];
  const userIds = [...new Set(rows.map((row) => row.user_id).filter(Boolean))];
  const profilesById = {};
  if (userIds.length) {
    const {data: profiles, error: profileError} = await supabaseClient
      .from("profiles")
      .select("id,username,avatar,status")
      .in("id", userIds);
    if (profileError) console.warn("No se pudieron cargar los perfiles:", profileError.message);
    else (profiles || []).forEach((profile) => { profilesById[profile.id] = profile; });
  }
  if (!rows.length) showEmpty();
  rows.forEach((row) => addMessage({...row, authorProfile:profilesById[row.user_id] || null}));
  setStatus("Conectado · #" + currentRoom);
}
function subscribeRoom() {
  if (!supabaseClient || !currentUser) return;
  if (currentChannel) supabaseClient.removeChannel(currentChannel);
  currentChannel = supabaseClient
    .channel("messages-" + currentRoom + "-" + currentUser.id)
    .on("postgres_changes", {
      event:"INSERT", schema:"public", table:"messages", filter:"room=eq." + currentRoom
    }, async (payload) => {
      const row = payload.new;
      let authorProfile = null;
      if (row.user_id) {
        const {data} = await supabaseClient
          .from("profiles")
          .select("id,username,avatar,status")
          .eq("id", row.user_id)
          .maybeSingle();
        authorProfile = data || null;
      }
      addMessage({...row, authorProfile});
    })
    .on("postgres_changes", {
      event:"DELETE", schema:"public", table:"messages"
    }, (payload) => {
      const deletedId = String(payload.old?.id ?? "");
      if (!deletedId) return;
      const item = messagesEl.querySelector('[data-message-id="' + deletedId + '"]');
      if (item) item.remove();
      displayedMessageIds.delete(deletedId);
      if (!messagesEl.querySelector(".message")) showEmpty();
    })
    .subscribe((state) => {
      if (state === "SUBSCRIBED") setStatus("Conectado · #" + currentRoom);
      if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") setStatus("Conexión en tiempo real interrumpida");
    });
}
function showDjoniWelcome() {
  displayedMessageIds.clear();
  messagesEl.replaceChildren();
  addMessage({username:"DJONI", content:"¡Hola! Soy DJONI, tu asistente de inteligencia artificial. ¿En qué puedo ayudarte?"});
  setStatus("Asistente de IA listo");
}
async function enterRoom(room) {
  if (!currentUser) {
    openAuth("Inicia sesión o crea una cuenta para entrar al chat.");
    return;
  }
  currentRoom = room;
  document.querySelectorAll(".room[data-room]").forEach((button) => {
    button.classList.toggle("active", button.dataset.room === room);
  });
  $("#roomTitle").textContent = room === "DJONI AI" ? "🤖 DJONI AI" : "# " + room;
  messageInput.placeholder = room === "DJONI AI" ? "Escribe tu pregunta a DJONI..." : "Escribe un mensaje en #" + room + "...";
  if (currentChannel) {
    supabaseClient.removeChannel(currentChannel);
    currentChannel = null;
  }
  if (room === "DJONI AI") {
    showDjoniWelcome();
    return;
  }
  await loadMessages();
  subscribeRoom();
}
async function loadCloudProfile(user) {
  if (!user || !supabaseClient) return;
  const {data, error} = await supabaseClient
    .from("profiles")
    .select("id,username,avatar,status")
    .eq("id", user.id)
    .maybeSingle();
  if (error) {
    console.error("loadCloudProfile:", error);
    setStatus("No se pudo cargar tu perfil");
    return;
  }
  if (data) {
    currentProfile = data;
  } else {
    const suggestedName = (user.user_metadata?.username || user.email?.split("@")[0] || "Usuario").trim().slice(0,24);
    const newProfile = {id:user.id, username:suggestedName || "Usuario", avatar:chosenAvatar || "🙂", status:""};
    const {data:created, error:createError} = await supabaseClient
      .from("profiles")
      .upsert(newProfile, {onConflict:"id"})
      .select("id,username,avatar,status")
      .single();
    if (createError) {
      console.error("create profile:", createError);
      setStatus("No se pudo crear tu perfil");
      return;
    }
    currentProfile = created;
  }
  chosenAvatar = currentProfile.avatar || "🙂";
  profileStatus = currentProfile.status || "";
  localStorage.setItem("fpba1_username", currentProfile.username);
  localStorage.setItem("fpba1_avatar", chosenAvatar);
  updateNames();
}
async function handleSession(session) {
  const nextUser = session?.user || null;
  const previousId = currentUser?.id || null;
  currentUser = nextUser;
  setLoggedInUI(currentUser);
  if (!currentUser) {
    setStatus("Inicia sesión para participar");
    return;
  }
  if (previousId !== currentUser.id) {
    await loadCloudProfile(currentUser);
    if (currentRoom === "DJONI AI") {
      showDjoniWelcome();
    } else {
      await loadMessages();
      subscribeRoom();
    }
  }
  authMessage.textContent = "Sesión iniciada: " + currentUser.email;
}

async function uploadSelectedFile(file) {
  if (!currentUser) { openAuth("Inicia sesión para compartir archivos."); return; }
  if (currentRoom === "DJONI AI") { alert("Los archivos todavía no se pueden enviar a DJONI AI. Prueba en una sala pública."); return; }
  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");
  if (!isImage && !isVideo) { alert("Selecciona una imagen o un vídeo."); return; }
  const maxBytes = isVideo ? 50 * 1024 * 1024 : 15 * 1024 * 1024;
  if (file.size > maxBytes) { alert(isVideo ? "El vídeo no puede superar 50 MB." : "La imagen no puede superar 15 MB."); return; }
  attachButton.disabled = true; setStatus("Subiendo archivo…");
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = currentUser.id + "/" + crypto.randomUUID() + "-" + safeName;
    const {error: uploadError} = await supabaseClient.storage.from("chat-media").upload(path, file, {contentType:file.type, upsert:false});
    if (uploadError) throw uploadError;
    const {data} = supabaseClient.storage.from("chat-media").getPublicUrl(path);
    const mediaContent = "MEDIA:" + JSON.stringify({url:data.publicUrl,type:isVideo ? "video" : "image"});
    const {error} = await supabaseClient.from("messages").insert({
      room:currentRoom, username:currentProfile?.username || currentUser.user_metadata?.username || "Usuario",
      content:mediaContent, user_id:currentUser.id
    });
    if (error) throw error;
    setStatus("Archivo enviado · #" + currentRoom);
  } catch (error) {
    console.error("uploadSelectedFile:", error);
    alert("No se pudo subir el archivo. Comprueba que el almacenamiento chat-media esté configurado en Supabase.");
    setStatus("Error al subir el archivo");
  } finally { attachButton.disabled = false; fileInput.value = ""; }
}
attachButton.addEventListener("click", () => {
  fileInput.click();
});
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) uploadSelectedFile(file);
});

async function sendMessage(event) {
  event.preventDefault();
  const content = messageInput.value.trim();
  if (!content) return;
  if (!currentUser) {
    openAuth("Inicia sesión para enviar mensajes.");
    return;
  }
  const submitButton = $(".composer .send-btn");
  submitButton.disabled = true;
  messageInput.disabled = true;
  if (currentRoom === "DJONI AI") {
    addMessage({username:currentProfile?.username || currentUser.user_metadata?.username || "Tú", content});
    messageInput.value = "";
    setStatus("DJONI está pensando…");
    try {
      const response = await fetch(SUPABASE_URL + "/functions/v1/djoni-chat", {
        method:"POST",
        headers:{"Content-Type":"application/json","apikey":SUPABASE_ANON_KEY},
        body:JSON.stringify({message:content})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo contactar con DJONI.");
      addMessage({username:"DJONI", content:data.answer || "No he recibido una respuesta."});
      setStatus("Asistente de IA listo");
    } catch (error) {
      console.error("DJONI:", error);
      addMessage({username:"DJONI", content:"No he podido responder: " + (error.message || "error de conexión")});
      setStatus("Error al conectar con DJONI");
    } finally {
      submitButton.disabled = false;
      messageInput.disabled = false;
      messageInput.focus();
    }
    return;
  }
  try {
    const {error} = await supabaseClient.from("messages").insert({
      room:currentRoom,
      username:currentProfile?.username || currentUser.user_metadata?.username || "Usuario",
      content,
      user_id:currentUser.id
    });
    if (error) throw error;
    messageInput.value = "";
    messageInput.focus();
    setStatus("Mensaje enviado · #" + currentRoom);
  } catch (error) {
    console.error("sendMessage:", error);
    setStatus("No se pudo enviar el mensaje");
    alert("No se pudo enviar el mensaje. Comprueba tu conexión e inténtalo de nuevo.");
  } finally {
    submitButton.disabled = false;
    messageInput.disabled = false;
  }
}

function renderProfilePreview() {
  profilePreview.replaceChildren();
  if (profilePhoto) {
    const img = document.createElement("img");
    img.src = profilePhoto;
    img.alt = "Vista previa";
    profilePreview.appendChild(img);
  } else {
    profilePreview.textContent = chosenAvatar || "🙂";
  }
}
function openProfile() {
  if (!currentUser) {
    openAuth("Inicia sesión para editar tu perfil.");
    return;
  }
  profileNameInput.value = currentProfile?.username || "";
  profileStatusInput.value = currentProfile?.status || "";
  chosenAvatar = currentProfile?.avatar || "🙂";
  document.querySelectorAll("#avatarChoices button").forEach((button) => {
    button.classList.toggle("selected", button.textContent === chosenAvatar);
  });
  renderProfilePreview();
  profileModal.classList.add("open");
  profileModal.setAttribute("aria-hidden", "false");
}
async function saveProfile() {
  if (!currentUser) {
    closeProfile();
    openAuth("Inicia sesión para editar tu perfil.");
    return;
  }
  const name = profileNameInput.value.trim().slice(0,24);
  const status = profileStatusInput.value.trim().slice(0,60);
  if (!name) {
    alert("Escribe tu nombre para continuar.");
    profileNameInput.focus();
    return;
  }
  const saveButton = $("#saveProfile");
  saveButton.disabled = true;
  const {data, error} = await supabaseClient.from("profiles").upsert({
    id:currentUser.id, username:name, avatar:chosenAvatar || "🙂", status,
    updated_at:new Date().toISOString()
  }, {onConflict:"id"}).select("id,username,avatar,status").single();
  saveButton.disabled = false;
  if (error) {
    console.error("saveProfile:", error);
    alert("No se pudo guardar el perfil. Inténtalo de nuevo.");
    return;
  }
  currentProfile = data;
  profileStatus = status;
  localStorage.setItem("fpba1_username", name);
  localStorage.setItem("fpba1_avatar", chosenAvatar || "🙂");
  // La foto se conserva solo en este navegador; no se comparte entre dispositivos.
  localStorage.setItem("fpba1_photo", profilePhoto);
  updateNames();
  closeProfile();
  if (currentRoom !== "DJONI AI") {
    await loadMessages();
    subscribeRoom();
  }
}

// Navegación de salas
$("#roomList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-room]");
  if (button) enterRoom(button.dataset.room);
});
$("#messageForm").addEventListener("submit", sendMessage);

// Cuenta
$("#openAuth").addEventListener("click", () => {
  if (currentUser) {
    authMessage.textContent = "Has iniciado sesión como " + currentUser.email;
    $("#signOutButton").hidden = false;
    $("#signInButton").hidden = true;
    $("#signUpButton").hidden = true;
    authUsername.hidden = true;
    $('label[for="authUsername"]').hidden = true;
  }
  openAuth();
});
$("#closeAuth").addEventListener("click", closeAuth);
authModal.addEventListener("click", (event) => { if (event.target === authModal) closeAuth(); });
$("#signUpButton").addEventListener("click", async () => {
  const email = authEmail.value.trim();
  const password = authPassword.value;
  const name = authUsername.value.trim();
  authMessage.textContent = "";
  if (!email || !password || !name) {
    authMessage.textContent = "Escribe tu correo, contraseña y nombre.";
    return;
  }
  if (password.length < 6) {
    authMessage.textContent = "La contraseña debe tener al menos 6 caracteres.";
    return;
  }
  const button = $("#signUpButton");
  button.disabled = true;
  const {data, error} = await supabaseClient.auth.signUp({
    email, password, options:{data:{username:name.slice(0,24)}}
  });
  button.disabled = false;
  if (error) {
    authMessage.textContent = "No se pudo crear la cuenta: " + error.message;
    return;
  }
  if (data.session) {
    authMessage.textContent = "¡Cuenta creada! Ya has iniciado sesión.";
    closeAuth();
  } else {
    authMessage.textContent = "Cuenta creada. Ahora inicia sesión con tu correo y contraseña.";
  }
});
const landingLoginButton = $("#landingLogin");
if (landingLoginButton) {
  landingLoginButton.addEventListener("click", () => {
    landingChatWindow = window.open("about:blank", "_blank");
    if (currentUser) {
      if (landingChatWindow) landingChatWindow.location.href = "chat.html";
      else window.location.href = "chat.html";
    } else {
      openAuth();
    }
  });
}

$("#signInButton").addEventListener("click", async () => {
  const email = authEmail.value.trim();
  const password = authPassword.value;
  authMessage.textContent = "";
  if (!email || !password) {
    authMessage.textContent = "Escribe tu correo y contraseña.";
    return;
  }
  const button = $("#signInButton");
  button.disabled = true;
  const {error} = await supabaseClient.auth.signInWithPassword({email,password});
  button.disabled = false;
  if (error) {
    authMessage.textContent = "No se pudo iniciar sesión: " + error.message;
    return;
  }
  authMessage.textContent = "¡Has iniciado sesión!";
  closeAuth();
  if (document.body.classList.contains("landing-only")) {
    if (landingChatWindow && !landingChatWindow.closed) {
      landingChatWindow.location.href = "chat.html";
    } else {
      window.location.href = "chat.html";
    }
  }
});
$("#signOutButton").addEventListener("click", async () => {
  const button = $("#signOutButton");
  button.disabled = true;
  const {error} = await supabaseClient.auth.signOut();
  button.disabled = false;
  if (error) {
    authMessage.textContent = "No se pudo cerrar sesión: " + error.message;
    return;
  }
  currentProfile = null;
  profilePhoto = "";
  localStorage.removeItem("fpba1_photo");
  closeAuth();
});

// Perfil
$(".profile-mini").addEventListener("click", openProfile);
$("#closeProfile").addEventListener("click", closeProfile);
profileModal.addEventListener("click", (event) => { if (event.target === profileModal) closeProfile(); });
$("#avatarChoices").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  chosenAvatar = button.textContent.trim();
  profilePhoto = "";
  $("#photoInput").value = "";
  document.querySelectorAll("#avatarChoices button").forEach((item) => item.classList.toggle("selected", item === button));
  renderProfilePreview();
});
$("#photoInput").addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    alert("Selecciona un archivo de imagen.");
    event.target.value = "";
    return;
  }
  if (file.size > 1200000) {
    alert("Elige una foto de menos de 1,2 MB.");
    event.target.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => { profilePhoto = reader.result; renderProfilePreview(); };
  reader.onerror = () => alert("No se pudo leer la imagen.");
  reader.readAsDataURL(file);
});
$("#saveProfile").addEventListener("click", saveProfile);
$("#randomProfile").addEventListener("click", () => {
  const names = ["Luna","Alex","Dani","Lucía","Leo","Noa","Sam","Mía"];
  profileNameInput.value = names[Math.floor(Math.random() * names.length)];
});

// Preferencias visuales
const savedTheme = localStorage.getItem("fpba1_theme");
if (savedTheme === "light") document.body.classList.add("light");
$("#themeToggle").textContent = document.body.classList.contains("light") ? "☀" : "☾";
$("#themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("light");
  const light = document.body.classList.contains("light");
  localStorage.setItem("fpba1_theme", light ? "light" : "dark");
  $("#themeToggle").textContent = light ? "☀" : "☾";
});
$("#privateRoom").addEventListener("click", () => {
  alert("Las salas privadas con código todavía no están disponibles.");
});

// Arranque
if (window.supabase?.createClient && SUPABASE_URL.startsWith("https://") && SUPABASE_ANON_KEY) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  setLoggedInUI(null);
  setStatus("Comprobando tu cuenta…");
  supabaseClient.auth.getSession().then(({data, error}) => {
    if (error) {
      console.error("getSession:", error);
      setStatus("No se pudo comprobar tu sesión");
      openAuth("No se pudo comprobar tu sesión. Recarga la página.");
      return;
    }
    handleSession(data.session);
    if (!data.session) setStatus("Inicia sesión para participar · Puedes explorar las salas.");
  });
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    // No ejecutar consultas dentro del callback de Supabase Auth.
    Promise.resolve().then(() => handleSession(session));
  });
} else {
  setLoggedInUI(null);
  setStatus("No se pudo conectar con el servicio de cuentas");
  openAuth("No se pudo conectar con el servicio de cuentas. Comprueba tu conexión.");
}

