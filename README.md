# FPBA1

Chat comunitario web en español.

## Publicar con GitHub Pages
1. En GitHub abre **Settings → Pages**.
2. En **Build and deployment**, elige **Deploy from a branch**.
3. Selecciona la rama `main` y la carpeta `/(root)`.
4. Pulsa **Save**. La dirección será https://abdelznaidi32-gif.github.io/FPBA1/.

## Conectar Supabase
1. En Supabase copia **Project URL** y la clave pública **anon/publishable**.
2. En `js/app.js`, sustituye `PEGA_AQUI_TU_SUPABASE_URL` y `PEGA_AQUI_TU_CLAVE_PUBLICA`.
3. La tabla `public.messages` debe existir y tener Realtime activado.

SQL inicial para pruebas:
```sql
create table public.messages (
  id bigint generated always as identity primary key,
  room text not null,
  username text not null,
  content text not null,
  created_at timestamptz default now()
);
alter table public.messages enable row level security;
create policy "Leer mensajes" on public.messages
for select to anon using (true);
create policy "Enviar mensajes" on public.messages
for insert to anon with check (
  length(username) between 1 and 24 and length(content) between 1 and 1500
);
```

**Importante:** estas políticas abiertas son solo para pruebas. Antes de abrirlo al público, añade autenticación, controles anti-spam y moderación. No pongas nunca la clave `service_role` en el código del navegador.

## Estado actual
Incluye interfaz adaptable, salas públicas de ejemplo, cambio de nombre, tema claro/oscuro y chat de demostración local. El chat compartido usa Supabase cuando se configura. DJONI, llamadas, mensajes de voz, perfiles completos y salas privadas reales aún requieren integración adicional.
