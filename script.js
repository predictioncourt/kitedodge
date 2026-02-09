const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const gameOverScreen = document.getElementById('game-over-screen');
const failReasonEl = document.getElementById('fail-reason');

// Ayarlar Elementleri
const settingsModal = document.getElementById('settings-modal');
const keyBindBtn = document.getElementById('key-bind-btn');
const keyBindMsg = document.getElementById('key-bind-msg');
const currentKeyDisplay = document.getElementById('current-key-display');

// Canvas Boyutlandırma
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Oyun Değişkenleri
let gameRunning = false;
let score = 0;
let currentDifficulty = 1; // 1: Normal, 2: Zor (Level 2)
// lastSpawnTime ve spawnInterval artık tek düşman mantığında gereksiz ama
// respawn gecikmesi için kullanabiliriz.
let lastSpawnTime = 0; 

// Tuş Ayarları
let attackKey = 'KeyA'; // Varsayılan A tuşu
let attackKeyDisplay = 'A';
let isBindingKey = false;
let isAttackMode = false; // A'ya basıldı mı?

// Oyuncu Ayarları
const player = {
    x: canvas.width / 2,
    y: canvas.height / 2,
    radius: 15,
    color: '#3498db',
    speed: 300, // Pixel per second (was 5 per frame)
    targetX: canvas.width / 2,
    targetY: canvas.height / 2,
    range: 200 // Saldırı Menzili
};

// Düşmanlar Dizisi
let enemies = [];
let projectiles = [];

// Yardımcı Fonksiyonlar
function getDistance(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
}

function randomRange(min, max) {
    return Math.random() * (max - min) + min;
}

// Oyun Başlatma/Sıfırlama
function startGame(level) {
    currentDifficulty = level;
    
    // UI Güncellemeleri
    document.getElementById('start-screen').classList.add('hidden');
    document.getElementById('settings-btn').classList.remove('hidden');
    document.getElementById('score-board').classList.remove('hidden');
    document.getElementById('tutorial').classList.remove('hidden');
    
    // Ayarlardaki seçimi de güncelle
    document.getElementById('difficulty-select').value = level;
    
    restartGame();
}

function updateDifficulty() {
    const select = document.getElementById('difficulty-select');
    currentDifficulty = parseInt(select.value);
    restartGame();
}

function restartGame() {
    gameRunning = true;
    score = 0;
    scoreEl.innerText = score;
    enemies = [];
    player.x = canvas.width / 2;
    player.y = canvas.height / 2;
    player.targetX = player.x;
    player.targetY = player.y;
    // spawnInterval değişkeni kaldırıldı
    isAttackMode = false;
    document.body.classList.remove('attack-mode');
    gameOverScreen.classList.add('hidden');
    requestAnimationFrame(gameLoop);
}

function gameOver(reason) {
    gameRunning = false;
    failReasonEl.innerText = reason;
    gameOverScreen.classList.remove('hidden');
    
    // Mermileri ve düşmanları temizle (Görsel olarak kalkmalı)
    projectiles = [];
    enemies = [];
    
    // Ekranı temizle ve son hali (boş) çiz
    draw();
}

// Ayarlar Menüsü Fonksiyonları
function toggleSettings() {
    settingsModal.classList.toggle('hidden');
    // Oyun durdurulabilir istenirse, şimdilik devam etsin
}

function startKeyBind() {
    isBindingKey = true;
    keyBindBtn.classList.add('binding');
    keyBindBtn.innerText = '...';
    keyBindMsg.classList.remove('hidden');
}

function updateKeyBinding(code, key) {
    attackKey = code;
    attackKeyDisplay = key.toUpperCase();
    
    // UI Güncelle
    keyBindBtn.innerText = attackKeyDisplay;
    currentKeyDisplay.innerText = attackKeyDisplay;
    
    // Reset
    isBindingKey = false;
    keyBindBtn.classList.remove('binding');
    keyBindMsg.classList.add('hidden');
}

// Projectile (Mermi) Sınıfı
class Projectile {
    constructor(x, y, targetX, targetY) {
        this.x = x;
        this.y = y;
        // Zorluk seviyesine göre özellikler
        if (currentDifficulty === 2) {
            this.radius = 14; // Level 2: Biraz daha kalın (User isteği: 12 -> 10)
            this.speed = 900;  // Level 2: Biraz daha hızlı (Pixel/sec)
        } else {
            this.radius = 8;  // Level 1: Normal
            this.speed = 540;   // Level 1: Normal (Pixel/sec)
        }
        this.color = '#f1c40f'; // Ezreal Q sarısı

        // Hedefe doğru açı hesapla
        const angle = Math.atan2(targetY - y, targetX - x);
        this.vx = Math.cos(angle) * this.speed;
        this.vy = Math.sin(angle) * this.speed;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Oyuncuya çarpma kontrolü
        const dist = getDistance(this.x, this.y, player.x, player.y);
        // Çarpışma hassasiyeti: Mermi yarıçapı + Oyuncu yarıçapı - biraz tolerans (daha adil hissettirsin)
        if (dist < this.radius + player.radius - 5) {
            gameOver("Mermiden kaçamadın! (Dodge başarısız)");
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.closePath();
        
        // Parlama efekti
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 4, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(241, 196, 15, 0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.closePath();
    }
}

// Düşman Sınıfı
class Enemy {
    constructor() {
        this.radius = 20;
        this.color = '#e74c3c';
        
        // 20 Vuruşluk Can
        this.maxHealth = 20;
        this.health = this.maxHealth;

        if (Math.random() < 0.5) {
            this.x = Math.random() < 0.5 ? -this.radius : canvas.width + this.radius;
            this.y = Math.random() * canvas.height;
        } else {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() < 0.5 ? -this.radius : canvas.height + this.radius;
        }

        // Zorluk seviyesine göre hız ve ateş sıklığı
        let baseSpeedMin = 120; // Pixel/sec
        let baseSpeedMax = 210; // Pixel/sec
        
        if (currentDifficulty === 2) {
            // Level 2: Hız %1 artar (User isteği: %10 -> %1)
            baseSpeedMin *= 1.01;
            baseSpeedMax *= 1.01;
            
            this.shotInterval = 1200; // 1.2 saniye (Daha sık)
        } else {
            this.shotInterval = 1500; // 1.5 saniye (Normal)
        }

        this.speed = randomRange(baseSpeedMin, baseSpeedMax); 
        
        // Turret (Arkadaki Daire) Ayarları
        this.turretRadius = 12;
        this.lastShotTime = Date.now();
    }

    update(dt) {
        const angle = Math.atan2(player.y - this.y, player.x - this.x);
        this.x += Math.cos(angle) * this.speed * dt;
        this.y += Math.sin(angle) * this.speed * dt;

        // Turret Konumlandırma (Düşmanın arkasında)
        // Düşman oyuncuya dönük olduğu için, tam tersi yönde (angle + PI) olacak
        this.turretX = this.x - Math.cos(angle) * 35; // 35 birim arkada
        this.turretY = this.y - Math.sin(angle) * 35;

        // Ateş Etme Kontrolü
        const now = Date.now();
        if (now - this.lastShotTime > this.shotInterval) {
            // Mermiyi turret konumundan oyuncunun şu anki konumuna ateşle
            // Mermi turret'ten çıkar
            projectiles.push(new Projectile(this.turretX, this.turretY, player.x, player.y));
            this.lastShotTime = now;
        }

        const dist = getDistance(this.x, this.y, player.x, player.y);
        if (dist - this.radius - player.radius < 0) {
            gameOver("Düşman sana dokundu! Mesafeyi koru.");
        }
    }

    draw() {
        // Turret (Daire) - Düşmanın arkasında görünsün diye önce çiziyoruz ama
        // "Arkasında" demek "kuyruk gibi" demek.
        // Görsel olarak düşmanın üstünde kalmasın, altında kalsın diye önce çiziyorum.
        if (this.turretX !== undefined) {
            ctx.beginPath();
            ctx.arc(this.turretX, this.turretY, this.turretRadius, 0, Math.PI * 2);
            ctx.fillStyle = '#8e44ad'; // Mor renkli turret
            ctx.fill();
            // Turret çerçevesi (belirginlik için)
            ctx.strokeStyle = '#2c3e50';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.closePath();
        }

        // Düşman Gövdesi
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.closePath();

        // Can Barı Arkaplanı
        ctx.fillStyle = 'red';
        ctx.fillRect(this.x - 20, this.y - 35, 40, 6);

        // Can Barı Doluluğu
        const healthPercent = this.health / this.maxHealth;
        ctx.fillStyle = '#2ecc71'; // Yeşil
        ctx.fillRect(this.x - 20, this.y - 35, 40 * healthPercent, 6);
        
        // Can Sayısı
        ctx.fillStyle = 'white';
        ctx.font = '10px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(this.health, this.x, this.y - 40);
    }
}

function spawnEnemy(timestamp) {
    // Sadece hiç düşman yoksa yeni bir tane oluştur
    if (enemies.length === 0) {
        enemies.push(new Enemy());
    }
}

function updatePlayer(dt) {
    const dist = getDistance(player.x, player.y, player.targetX, player.targetY);
    const moveAmount = player.speed * dt;
    
    // Titremeyi önlemek için: Eğer mesafe hızdan küçükse direkt hedefe ışınlan
    if (dist > 0) {
        if (dist < moveAmount) {
            player.x = player.targetX;
            player.y = player.targetY;
        } else {
            const angle = Math.atan2(player.targetY - player.y, player.targetX - player.x);
            player.x += Math.cos(angle) * moveAmount;
            player.y += Math.sin(angle) * moveAmount;
        }
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Saldırı Menzili (Sadece Attack Mode aktifse göster)
    if (isAttackMode) {
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.range, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.closePath();
    }

    // Oyuncu
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.fillStyle = player.color;
    ctx.fill();
    
    // Hareket Hedefi
    if (getDistance(player.x, player.y, player.targetX, player.targetY) > 5) {
        ctx.beginPath();
        ctx.arc(player.targetX, player.targetY, 3, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0, 255, 0, 0.5)";
        ctx.fill();
    }

    enemies.forEach(enemy => enemy.draw());
    
    // Mermileri Çiz
    projectiles.forEach(proj => proj.draw());
}

let lastTime = 0;
function gameLoop(timestamp) {
    if (!gameRunning) {
        lastTime = 0;
        return;
    }

    if (!lastTime) lastTime = timestamp;
    let dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    // Delta time çok büyükse (örn: sekme değişimi sonrası), sabitle
    if (dt > 0.1) dt = 0.1;

    spawnEnemy(timestamp);
    
    updatePlayer(dt);
    enemies.forEach(enemy => enemy.update(dt));

    // Mermileri Güncelle ve Ekrandan Çıkanları Sil
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const proj = projectiles[i];
        proj.update(dt);
        
        // Ekran dışına çıktıysa sil
        if (proj.x < -50 || proj.x > canvas.width + 50 || 
            proj.y < -50 || proj.y > canvas.height + 50) {
            projectiles.splice(i, 1);
        }
    }
    
    draw();

    requestAnimationFrame(gameLoop);
}

// --- KONTROLLER ---

// Klavye Kontrolleri (Saldırı Modu ve Tuş Atama)
window.addEventListener('keydown', (e) => {
    // Eğer tuş atama modundaysak
    if (isBindingKey) {
        updateKeyBinding(e.code, e.key);
        return;
    }

    // Saldırı Tuşuna Basıldı mı? (Örn: A)
    if (e.code === attackKey && gameRunning) {
        isAttackMode = true;
        document.body.classList.add('attack-mode'); // CSS ile cursor değişecek
    }
});

// Sağ Tık: Hareket (mousedown ile daha seri tepki)
window.addEventListener('mousedown', (e) => {
    if (!gameRunning) return;

    // Sağ Tık (Button 2)
    if (e.button === 2) {
        // Sağ tık her zaman saldırı modunu iptal eder ve hareket eder
        isAttackMode = false;
        document.body.classList.remove('attack-mode');

        player.targetX = e.clientX;
        player.targetY = e.clientY;
    }
});

// Context Menu'yu engelle (Sadece görsel engelleme)
window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
});

// Sol Tık: Saldırı
window.addEventListener('click', (e) => {
    if (!gameRunning) return;
    
    // UI elementlerine tıklamayı engelle (Basit kontrol)
    if (e.target.closest('#settings-modal') || e.target.closest('#settings-btn')) return;

    // SADECE Attack Mode açıksa saldırı yapılabilir
    if (isAttackMode) {
        const clickX = e.clientX;
        const clickY = e.clientY;
        
        // --- YENİ MANTIK: MENZİL İÇİNDEKİ EN YAKIN DÜŞMANI BUL ---
        // Kullanıcı yere tıklasa bile, menzil içinde bir düşman varsa ona vurur (Attack Move)
        
        let targetEnemyIndex = -1;
        let minDistanceToEnemy = Infinity;

        // Önce tıklanan noktaya en yakın düşmanı değil,
        // OYUNCUNUN MENZİLİ içindeki en yakın düşmanı bulmamız lazım.
        // LoL mantığı: Tıkladığın yere en yakın düşman mı? Yoksa sana en yakın mı?
        // Genelde "Attack Move Click" imlece en yakın düşmana saldırır, eğer imleç boşluğa ise
        // menzil içindeki en yakın düşmana saldırır.
        // Kullanıcı "menzil içindeyse direk vursun" dediği için:
        // İmleç yerine bakmaksızın, menzil içindeki düşmana vuralım.
        // Zaten şu an tek düşman var ama genel mantığı kuralım.

        for (let i = 0; i < enemies.length; i++) {
            const enemy = enemies[i];
            const distToPlayer = getDistance(player.x, player.y, enemy.x, enemy.y);

            // Eğer düşman menzil içindeyse (Menzil + Düşman Yarıçapı)
            if (distToPlayer <= player.range + enemy.radius) {
                // Şimdilik ilk bulduğunu veya en yakınını seçebiliriz.
                // Tek düşman olduğu için direkt bunu hedef alabiliriz.
                targetEnemyIndex = i;
                break; 
            }
        }

        if (targetEnemyIndex !== -1) {
            const enemy = enemies[targetEnemyIndex];
            
            // HEDEF VURULDU (Otomatik)
            enemy.health--; 
            score += 10;
            scoreEl.innerText = score;
            
            if (enemy.health <= 0) {
                enemies.splice(targetEnemyIndex, 1);
            }
            
            // Başarılı vuruş -> Modu kapat
            isAttackMode = false;
            document.body.classList.remove('attack-mode');
            
            // ÖNEMLİ: Saldırı yapıldığı için hareket ETMEMELİ.
            // (Mevcut hedef noktasını olduğu yerde bırakabiliriz veya durdurabiliriz)
            player.targetX = player.x;
            player.targetY = player.y;

        } else {
            // Menzilde kimse yoksa -> Tıklanan yere yürü (Attack Move)
            player.targetX = clickX;
            player.targetY = clickY;
            isAttackMode = false;
            document.body.classList.remove('attack-mode');
        }
    }
});

requestAnimationFrame(gameLoop);
