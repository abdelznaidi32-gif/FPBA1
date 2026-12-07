// FPBA1 — configuración
// Pega aquí la URL y la clave pública (anon/publishable) de tu proyecto Supabase.
// Nunca uses la clave service_role en el navegador.
const SUPABASE_URL = "https://tkttgqxfowpzumvbmzyp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_uBqrfqqXPjRatfjoVhyp3A_lPBzjrRH";

let currentRoom = "General";
let username = localStorage.getItem("fpba1_username") || "Usuario";
let profileAvatar = localStorage.getItem("fpba1_avatar") || "🙂";
let profilePhoto = localStorage.getItem("fpba1_photo") || "";
let profileStatus = localStorage.getItem("fpba1_status") || "";
let supabaseClient = null;
let channel = null;

const messagesEl = document.getElementById("messages");
const input = document.getElementById("messageInput");
const statusEl = document.getElementById("connectionStatus");

function updateNames() {
  document.getElementById("profileName").textContent = username;
  document.getElementById("topName").textContent = username;
  const avatarLetter = document.getElementById("avatarLetter");
  const tinyAvatar = document.querySelector(".avatar.tiny");
  [avatarLetter,tinyAvatar].forEach(el => { el.innerHTML = ""; if (profilePhoto) { const img=document.createElement("img"); img.src=profilePhoto; el.appendChild(img); } else { el.textContent=profileAvatar || username.charAt(0).toUpperCase(); } });
  document.querySelector(".profile-mini small").textContent = profileStatus || "Cuenta FPBA1";
}
function showLoginNotice() {
  messagesEl.innerHTML = '<div class="empty-state"><div>🔐</div><strong>Inicia sesión para entrar al chat</strong><p>Crea una cuenta o inicia sesión para leer y enviar mensajes.</p></div>';
}
function showEmpty() {
  messagesEl.innerHTML = '<div class="empty-state"><div>💬</div><strong>¡Empieza la conversación!</strong><p>Envía el primer mensaje de esta sala.</p></div>';
}
function addMessage(message) {
  const empty = messagesEl.querySelector(".empty-state");
  if (empty) empty.remove();
  const item = document.createElement("article");
  item.className = "message";
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  const ownMessage = message.username === username;
  const authorProfile = message.authorProfile || null;
  if (ownMessage && profilePhoto) {
    const img = document.createElement("img"); img.src = profilePhoto; avatar.appendChild(img);
  } else {
    avatar.textContent = authorProfile?.avatar || (message.username || "?").charAt(0).toUpperCase();
  }
  const body = document.createElement("div");
  const meta = document.createElement("div");
  meta.className = "message-meta";
  meta.textContent = message.username || "Invitado";
  const time = document.createElement("time");
  time.textContent = message.created_at ? new Date(message.created_at).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}) : "ahora";
  meta.appendChild(time);
  if (authorProfile?.status) {
    const status = document.createElement("small");
    status.textContent = " · " + authorProfile.status;
    meta.appendChild(status);
  }
  const text = document.createElement("div");
  text.className = "message-text";
  text.textContent = message.content || "";
  body.append(meta,text); item.append(avatar,body); messagesEl.appendChild(item);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
async function loadMessages() {
  showEmpty();
  if (!supabaseClient) return;
  const {data:{session}} = await supabaseClient.auth.getSession();
  if (!session) { showLoginNotice(); return; }
  const {data,error} = await supabaseClient.from("messages").select("*").eq("room",currentRoom).order("created_at",{ascending:true}).limit(100);
  if (error) { statusEl.textContent = "No se pudo cargar: " + error.message; console.error("Error al cargar mensajes:",error); return; }
  showEmpty();
  const rows = data || [];
  const ids = [...new Set(rows.map(m => m.user_id).filter(Boolean))];
  let profiles = {};
  if (ids.length) {
    const {data: profileRows, error: profileError} = await supabaseClient.from("profiles").select("id,username,avatar,status").in("id",ids);
    if (!profileError) (profileRows || []).forEach(p => profiles[p.id] = p);
    else console.warn("No se pudieron cargar los perfiles:", profileError.message);
  }
  rows.forEach(m => addMessage({...m, authorProfile:profiles[m.user_id] || null}));
}
function subscribeRoom() {
  if (!supabaseClient) return;
  if (channel) supabaseClient.removeChannel(channel);
  channel = supabaseClient.channel("room-" + currentRoom)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"room=eq."+currentRoom},async payload => {
      const message = payload.new;
      if (message.user_id) {
        const {data:profile} = await supabaseClient.from("profiles").select("id,username,avatar,status").eq("id",message.user_id).maybeSingle();
        addMessage({...message,authorProfile:profile || null});
      } else addMessage(message);
    })
    .subscribe();
}
document.getElementById("roomList").addEventListener("click", async event => {
  const button = event.target.closest("[data-room]");
  if (!button) return;
  const {data:{session}} = await supabaseClient.auth.getSession();
  if (!session) { openAuth(); authMessage.textContent = "Inicia sesión o crea una cuenta para entrar al chat."; return; }
  currentRoom = button.dataset.room;
  document.querySelectorAll(".room[data-room]").forEach(el => el.classList.toggle("active",el === button));
  document.getElementById("roomTitle").textContent = "# " + currentRoom;
  input.placeholder = "Escribe un mensaje en #" + currentRoom + "...";
  await loadMessages(); subscribeRoom();
});
document.getElementById("messageForm").addEventListener("submit", async event => {
  event.preventDefault();
  const content = input.value.trim();
  if (!content) return;
  if (!supabaseClient) { openAuth(); return; }
  const {data:{session}} = await supabaseClient.auth.getSession();
  if (!session) { openAuth(); authMessage.textContent = "Inicia sesión o crea una cuenta para enviar mensajes."; return; }
  if (!supabaseClient) {
    addMessage({username,content,created_at:new Date().toISOString()});
    input.value = "";
    statusEl.textContent = "Demostración local — conecta Supabase para chatear en vivo";
    return;
  }
  const {data:{session}} = await supabaseClient.auth.getSession();
  const {error} = await supabaseClient.from("messages").insert({room:currentRoom,username,content,user_id:session?.user?.id || null});
  if (error) { alert("Error de Supabase: " + error.message); console.error("Error al enviar mensaje:",error); return; }
  input.value = "";
});
const profileModal = document.getElementById("profileModal");
const profileNameInput = document.getElementById("profileNameInput");
const profileStatusInput = document.getElementById("profileStatusInput");
const profilePreview = document.getElementById("profilePreview");
let chosenAvatar = profileAvatar;
function renderProfilePreview() {
  profilePreview.innerHTML = "";
  if (profilePhoto) { const img=document.createElement("img"); img.src=profilePhoto; profilePreview.appendChild(img); }
  else profilePreview.textContent = chosenAvatar || "?";
}
async function openProfile() {
  if (supabaseClient) { const {data:{session}} = await supabaseClient.auth.getSession(); if (!session) { openAuth(); return; } }
  profileNameInput.value = username;
  profileStatusInput.value = profileStatus;
  chosenAvatar = profileAvatar;
  document.querySelectorAll("#avatarChoices button").forEach(b => b.classList.toggle("selected",b.textContent === chosenAvatar));
  renderProfilePreview();
  profileModal.classList.add("open"); profileModal.setAttribute("aria-hidden","false");
}
function closeProfile() { profileModal.classList.remove("open"); profileModal.setAttribute("aria-hidden","true"); }
document.getElementById("changeName").addEventListener("click",openProfile);
document.querySelector(".profile-mini").addEventListener("click",openProfile);
document.getElementById("closeProfile").addEventListener("click",closeProfile);
profileModal.addEventListener("click",e => { if(e.target === profileModal) closeProfile(); });
document.getElementById("avatarChoices").addEventListener("click",e => {
  const b=e.target.closest("button"); if(!b) return;
  chosenAvatar=b.textContent; profilePhoto="";
  document.getElementById("photoInput").value="";
  document.querySelectorAll("#avatarChoices button").forEach(x=>x.classList.toggle("selected",x===b));
  renderProfilePreview();
});
document.getElementById("photoInput").addEventListener("change",e => {
  const file=e.target.files && e.target.files[0]; if(!file) return;
  if(file.size > 1200000) { alert("Elige una foto de menos de 1,2 MB."); e.target.value=""; return; }
  const reader=new FileReader(); reader.onload=()=>{ profilePhoto=reader.result; renderProfilePreview(); }; reader.readAsDataURL(file);
});
document.getElementById("saveProfile").addEventListener("click",async () => {
  const next=profileNameInput.value.trim();
  if(!next) { alert("Escribe tu nombre para continuar."); profileNameInput.focus(); return; }
  username=next.slice(0,24); profileAvatar=chosenAvatar || "🙂"; profileStatus=profileStatusInput.value.trim().slice(0,60);
  localStorage.setItem("fpba1_username",username); localStorage.setItem("fpba1_avatar",profileAvatar);
  localStorage.setItem("fpba1_photo",profilePhoto); localStorage.setItem("fpba1_status",profileStatus);
  localStorage.setItem("fpba1_profile_done","1"); updateNames();
  if (supabaseClient) {
    const {data:{session}} = await supabaseClient.auth.getSession();
    if (session && session.user) {
      const {error} = await supabaseClient.from("profiles").upsert({
        id: session.user.id, username, avatar: profileAvatar, status: profileStatus, updated_at: new Date().toISOString()
      }, {onConflict:"id"});
      if (error) { alert("No se pudo guardar el perfil en la nube: " + error.message); console.error(error); return; }
    }
  }
  closeProfile();
});
document.getElementById("randomProfile").addEventListener("click",() => {
  const names=["Luna","Alex","Dani","Lucía","Leo","Noa","Sam","Mía"];
  profileNameInput.value=names[Math.floor(Math.random()*names.length)];
});
document.getElementById("themeToggle").addEventListener("click",() => document.body.classList.toggle("light"));
document.getElementById("privateRoom").addEventListener("click",() => alert("Las salas privadas con código estarán disponibles en una próxima versión."));
updateNames();
if (!localStorage.getItem("fpba1_profile_done")) openProfile();
if (window.supabase && SUPABASE_URL.startsWith("https://") && SUPABASE_ANON_KEY.length > 20) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
  statusEl.textContent = "Conectado a Supabase";
} else {
  statusEl.textContent = "Servicio de cuentas no disponible";
  input.disabled = true;
  document.querySelector(".composer .send-btn").disabled = true;
  showLoginNotice();
}

// Cuenta FPBA1: registro e inicio de sesión con Supabase Auth
const authModal = document.getElementById("authModal");
const authMessage = document.getElementById("authMessage");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authUsername = document.getElementById("authUsername");
const signOutButton = document.getElementById("signOutButton");

function openAuth() {
  authMessage.textContent = "";
  authModal.classList.add("open");
  authModal.setAttribute("aria-hidden","false");
}
function closeAuth() {
  authModal.classList.remove("open");
  authModal.setAttribute("aria-hidden","true");
}
document.getElementById("openAuth").addEventListener("click",openAuth);
document.getElementById("closeAuth").addEventListener("click",closeAuth);
authModal.addEventListener("click",event => { if(event.target === authModal) closeAuth(); });

async function loadCloudProfile(user) {
  if (!user || !supabaseClient) return;
  const {data,error} = await supabaseClient.from("profiles").select("username,avatar,status").eq("id",user.id).maybeSingle();
  if (error) { console.error("No se pudo cargar el perfil:",error); return; }
  if (data) {
    username = data.username;
    profileAvatar = data.avatar || "🙂";
    profileStatus = data.status || "";
    localStorage.setItem("fpba1_username",username);
    localStorage.setItem("fpba1_avatar",profileAvatar);
    localStorage.setItem("fpba1_status",profileStatus);
    localStorage.setItem("fpba1_profile_done","1");
    updateNames();
    await loadMessages();
  } else {
    const savedName = (user.user_metadata && user.user_metadata.username) || username;
    const initialName = (savedName && savedName !== "Invitado" ? savedName : "Usuario").slice(0,24);
    const {error:insertError} = await supabaseClient.from("profiles").insert({
      id:user.id, username:initialName, avatar:profileAvatar || "🙂", status:profileStatus || ""
    });
    if (insertError) console.error("No se pudo crear el perfil:",insertError);
    else {
      username = initialName;
      localStorage.setItem("fpba1_username",username);
      updateNames();
      await loadMessages();
    }
  }
}

function showAuthState(session) {
  const loggedIn = !!(session && session.user);
  signOutButton.hidden = !loggedIn;
  document.getElementById("signInButton").hidden = loggedIn;
  document.getElementById("signUpButton").hidden = loggedIn;
  authUsername.hidden = loggedIn;
  const usernameLabel = document.querySelector('label[for="authUsername"]');
  if (usernameLabel) usernameLabel.hidden = loggedIn;
  document.getElementById("openAuth").textContent = loggedIn ? "Mi cuenta / Salir" : "Entrar / Crear cuenta";
  input.disabled = !loggedIn;
  document.querySelector(".composer .send-btn").disabled = !loggedIn;
  document.querySelector(".composer .attach").disabled = !loggedIn;
  input.placeholder = loggedIn ? "Escribe un mensaje en #" + currentRoom + "..." : "Inicia sesión para escribir...";
  document.querySelector(".profile-mini small").textContent = loggedIn ? (profileStatus || "Cuenta FPBA1") : "Inicia sesión para participar";
  if (!loggedIn) { if (channel) supabaseClient.removeChannel(channel); channel = null; showLoginNotice(); }
  if (loggedIn) {
    loadCloudProfile(session.user);
    loadMessages().then(subscribeRoom);
    authMessage.textContent = "Sesión iniciada: " + session.user.email;
  } else {
    authMessage.textContent = "";
  }
}

if (supabaseClient && supabaseClient.auth) {
  supabaseClient.auth.getSession().then(({data}) => { showAuthState(data.session); if (!data.session) openAuth(); });
  supabaseClient.auth.onAuthStateChange((_event,session) => showAuthState(session));

  document.getElementById("signUpButton").addEventListener("click",async () => {
    const email = authEmail.value.trim();
    const password = authPassword.value;
    const name = authUsername.value.trim();
    authMessage.textContent = "";
    if (!email || !password || !name) { authMessage.textContent = "Escribe tu correo, contraseña y nombre."; return; }
    if (password.length < 6) { authMessage.textContent = "La contraseña debe tener al menos 6 caracteres."; return; }
    const {error} = await supabaseClient.auth.signUp({
      email,password,options:{data:{username:name.slice(0,24)},emailRedirectTo:window.location.origin + window.location.pathname}
    });
    if (error) { authMessage.textContent = "No se pudo crear la cuenta: " + error.message; return; }
    authMessage.textContent = "¡Cuenta creada! Ya puedes iniciar sesión.";
  });

  document.getElementById("signInButton").addEventListener("click",async () => {
    const email = authEmail.value.trim();
    const password = authPassword.value;
    authMessage.textContent = "";
    if (!email || !password) { authMessage.textContent = "Escribe tu correo y contraseña."; return; }
    const {error} = await supabaseClient.auth.signInWithPassword({email,password});
    if (error) { authMessage.textContent = "No se pudo iniciar sesión: " + error.message; return; }
    authMessage.textContent = "¡Has iniciado sesión!";
    closeAuth();
  });

  signOutButton.addEventListener("click",async () => {
    const {error} = await supabaseClient.auth.signOut();
    if (error) { authMessage.textContent = "No se pudo cerrar sesión: " + error.message; return; }
    username = "Usuario";
    localStorage.setItem("fpba1_username",username);
    updateNames();
    closeAuth();
  });
} else {
  document.getElementById("openAuth").addEventListener("click",() => {
    authMessage.textContent = "No se pudo conectar con el servicio de cuentas. Recarga la página e inténtalo de nuevo.";
  });
}
