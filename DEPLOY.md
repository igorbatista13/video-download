# Deploy do Video Downloader em webmonkey.com.br/video

## Passo 1: Instalar dependencias no servidor

```bash
# Conectar via SSH
ssh usuario@seu-servidor

# Instalar Node.js (se ainda nao tiver)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Instalar yt-dlp
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
sudo chmod a+rx /usr/local/bin/yt-dlp

# Verificar instalacao
node --version
yt-dlp --version

# Instalar PM2 (gerenciador de processos)
sudo npm install -g pm2
```

## Passo 2: Fazer upload dos arquivos

```bash
# No seu computador local, compactar os arquivos
cd /Users/igor/Desktop/Webmonkey/Video-Download
tar -czvf video-downloader.tar.gz server.js package.json public/

# Enviar para o servidor
scp video-downloader.tar.gz usuario@seu-servidor:/tmp/
```

## Passo 3: Configurar no servidor

```bash
# No servidor
sudo mkdir -p /var/www/video-downloader
cd /var/www/video-downloader

# Extrair arquivos
sudo tar -xzvf /tmp/video-downloader.tar.gz

# Criar pasta de downloads
sudo mkdir -p downloads
sudo chown -R www-data:www-data /var/www/video-downloader

# Instalar dependencias
npm install --production

# Definir porta (diferente da principal do site)
export PORT=3001
```

## Passo 4: Configurar nginx

Edite seu arquivo de configuracao nginx (geralmente `/etc/nginx/sites-available/webmonkey.com.br`):

```bash
sudo nano /etc/nginx/sites-available/webmonkey.com.br
```

Adicione dentro do bloco `server {}`:

```nginx
# Proxy para o app Video Downloader
location /video {
    rewrite ^/video(.*)$ $1 break;

    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_cache_bypass $http_upgrade;

    proxy_read_timeout 300s;
    proxy_connect_timeout 75s;
    proxy_send_timeout 300s;
    client_max_body_size 10M;
}

location /video/downloads {
    alias /var/www/video-downloader/downloads;
    expires 10m;
}
```

Testar e recarregar nginx:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## Passo 5: Iniciar o app com PM2

```bash
cd /var/www/video-downloader

# Iniciar com PM2
PORT=3001 pm2 start server.js --name "video-downloader"

# Salvar para reiniciar automaticamente
pm2 save
pm2 startup
```

## Passo 6: Testar

Acesse: https://webmonkey.com.br/video

## Comandos uteis

```bash
# Ver logs
pm2 logs video-downloader

# Reiniciar
pm2 restart video-downloader

# Parar
pm2 stop video-downloader

# Status
pm2 status

# Atualizar yt-dlp (fazer periodicamente)
sudo yt-dlp -U
```

## Solucao de problemas

### Erro "yt-dlp not found"
```bash
# Verificar se esta instalado
which yt-dlp

# Reinstalar se necessario
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
sudo chmod a+rx /usr/local/bin/yt-dlp
```

### Erro de permissao na pasta downloads
```bash
sudo chown -R www-data:www-data /var/www/video-downloader/downloads
sudo chmod 755 /var/www/video-downloader/downloads
```

### Videos nao baixam (erro 403/forbidden)
Atualize o yt-dlp:
```bash
sudo yt-dlp -U
```
