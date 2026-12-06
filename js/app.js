// FPBA1 — configuración
// Pega aquí la URL y la clave pública (anon/publishable) de tu proyecto Supabase.
// Nunca uses la clave service_role en el navegador.
const SUPABASE_URL = "https://tkttgqxfowpzumvbmzyp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_uBqrfqqXPjRatfjoVhyp3A_lPBzjrRH";

let currentRoom = "General";
let username = localStorage.getItem("fpba1_username") || "Invitado";
let supabaseClient = null;
let channel = null;

const messagesEl = document.getElementById("messages");
const input = document.getElementById("messageInput");
const statusEl = document.getElementById("connectionStatus");

function updateNames() {
  document.getElementById("profileName").textContent = username;
  document.getElementById("topName").textContent = username;
  document.getElementById("avatarLetter").textContent = username.charAt(0).toUpperCase();
  document.querySelector(".avatar.tiny").textContent = username.charAt(0).toUpperCase();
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
  avatar.textContent = (message.username || "?").charAt(0).toUpperCase();
  const body = document.createElement("div");
  const meta = document.createElement("div");
  meta.className = "message-meta";
  meta.textContent = message.username || "Invitado";
  const time = document.createElement("time");
  time.textContent = message.created_at ? new Date(message.created_at).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}) : "ahora";
  meta.appendChild(time);
  const text = document.createElement("div");
  text.className = "message-text";
  text.textContent = message.content || "";
  body.append(meta,text); item.append(avatar,body); messagesEl.appendChild(item);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
async function loadMessages() {
  showEmpty();
  if (!supabaseClient) return;
  const {data,error} = await supabaseClient.from("messages").select("*").eq("room",currentRoom).order("created_at",{ascending:true}).limit(100);
  if (error) { statusEl.textContent = "No se pudo cargar: " + error.message; console.error("Error al cargar mensajes:",error); return; }
  showEmpty();
  (data || []).forEach(addMessage);
}
function subscribeRoom() {
  if (!supabaseClient) return;
  if (channel) supabaseClient.removeChannel(channel);
  channel = supabaseClient.channel("room-" + currentRoom)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"room=eq."+currentRoom},payload => addMessage(payload.new))
    .subscribe();
}
document.getElementById("roomList").addEventListener("click", async event => {
  const button = event.target.closest("[data-room]");
  if (!button) return;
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
  if (!supabaseClient) {
    addMessage({username,content,created_at:new Date().toISOString()});
    input.value = "";
    statusEl.textContent = "Demostración local — conecta Supabase para chatear en vivo";
    return;
  }
  const {error} = await supabaseClient.from("messages").insert({room:currentRoom,username,content});
  if (error) { alert("Error de Supabase: " + error.message); console.error("Error al enviar mensaje:",error); return; }
  input.value = "";
});
document.getElementById("changeName").addEventListener("click",() => {
  const next = prompt("¿Qué nombre quieres usar?",username);
  if (next && next.trim()) { username = next.trim().slice(0,24); localStorage.setItem("fpba1_username",username); updateNames(); }
});
document.getElementById("themeToggle").addEventListener("click",() => document.body.classList.toggle("light"));
document.getElementById("privateRoom").addEventListener("click",() => alert("Las salas privadas con código estarán disponibles en una próxima versión."));
updateNames();
if (window.supabase && SUPABASE_URL.startsWith("https://") && SUPABASE_ANON_KEY.length > 20) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
  statusEl.textContent = "Conectando…";
  loadMessages().then(subscribeRoom);
  statusEl.textContent = "Conectado a Supabase";
} else {
  statusEl.textContent = "Modo demostración — falta configurar Supabase";
  showEmpty();
}