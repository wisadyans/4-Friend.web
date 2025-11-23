// Konfigurasi Firebase Realtime Database (WAJIB DIPAKAI)
// PENTING: GANTI API KEY INI DENGAN KUNCI ANDA YANG VALID!
const firebaseConfig = {
    apiKey: "AIzaSyDJFYPgmUL1tKHkPuUCE4H9vJcj2NxmiA", // API KEY DARI USER
    authDomain: "the4zone1.firebaseapp.com",
    databaseURL: "https://the4zone1-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "the4zone1",
    storageBucket: "the4zone1.firebasestorage.app",
    messagingSenderId: "518944079049",
    appId: "1:518944079049:web:e324b4b6e23f0cd6ae118",
    measurementId: "G-MBPGKWQ983"
};

// ===================================
// 1. VARIABEL & INISIALISASI
// ===================================

let app;
let db;
let messagesRef;

// Data user saat ini {username, password, canChangePass}
// canChangePass: true = BISA ganti password (hanya sekali)
// canChangePass: false = TIDAK BISA ganti password lagi
let currentUser = null; 
let isProcessingLogin = false; 
let replyToMessageId = null; 
let renderedMessageKeys = new Set(); 
let messageQueue = []; 

// Elemen DOM
const loginPopupOverlay = document.getElementById('login_popup_overlay');
const loginButton = document.getElementById('login_button');
const usernameInput = document.getElementById('username_input');
const passwordInput = document.getElementById('password_input');
const errorMessage = document.getElementById('error_message');
const chatroomContainer = document.getElementById('chatroom_container');
const messageListContainer = document.getElementById('message_list_container');
const messageInput = document.getElementById('message_input'); // SEKARANG INI ADALAH TEXTAREA
const sendButton = document.getElementById('send_button');
const displayUsername = document.getElementById('display_username');
const mobileDisplayUsername = document.getElementById('mobile_display_username');
const themeToggleButton = document.getElementById('theme_toggle_button');
const themeToggleText = document.getElementById('theme_toggle_text');
const mobileThemeToggleButton = document.getElementById('mobile_theme_toggle_button');
const mobileThemeToggleText = document.getElementById('mobile_theme_toggle_text');
const hamburgerMenu = document.getElementById('hamburger_chat_menu');
const mobileMenu = document.getElementById('mobile_slide_menu');
const closeMenuButton = document.getElementById('close_menu_button');
const replyBar = document.getElementById('reply_bar');
const repliedMessageText = document.getElementById('replied_message_text');
const cancelReplyButton = document.getElementById('cancel_reply_button');
// Tombol Ganti Password (PC dan Mobile)
const changePassPcButton = document.getElementById('change_pass_pc_button'); 
const changePassMobileButton = document.getElementById('change_pass_mobile_button'); 
const passwordPopupOverlay = document.getElementById('password_popup_overlay');
const newPasswordInput = document.getElementById('new_password_input');
const savePasswordButton = document.getElementById('save_password_button');
const cancelPasswordButton = document.getElementById('cancel_password_button');
const passwordErrorMessage = document.getElementById('password_error_message');


// Fungsi untuk inisialisasi Firebase dan auth state
function initializeFirebase() {
    try {
        if (!app) {
            app = firebase.initializeApp(firebaseConfig);
            db = firebase.database();
            messagesRef = db.ref('messages'); // Message collection reference
            console.log("Firebase Inisialisasi Berhasil.");
            return true;
        }
        return true;
    } catch (e) {
        console.error("Gagal inisialisasi Firebase:", e);
        // Tampilkan pesan error jika inisialisasi gagal (misalnya API key salah)
        if (loginPopupOverlay) loginPopupOverlay.classList.remove('hidden');
        if (errorMessage) errorMessage.textContent = 'ERROR: Gagal inisialisasi Firebase. Cek konfigurasi Anda.';
        return false;
    }
}


// ===================================
// 2. TEMA & RESPONSIVITAS
// ===================================

/**
 * Fungsi untuk menerapkan tema saat load
 */
function applyThemeOnLoad() {
    const savedTheme = localStorage.getItem('theme');
    const isLightMode = savedTheme === 'light';
    const htmlElement = document.documentElement; // Menggunakan <html> element

    if (isLightMode) {
        htmlElement.classList.add('light_mode');
        // Pastikan elemen ini ada sebelum diakses
        if (themeToggleText) themeToggleText.textContent = 'Gelap';
        if (mobileThemeToggleText) mobileThemeToggleText.textContent = 'Gelap';
    } else {
        htmlElement.classList.remove('light_mode');
        if (themeToggleText) themeToggleText.textContent = 'Terang';
        if (mobileThemeToggleText) mobileThemeToggleText.textContent = 'Terang';
    }
}

/**
 * Fungsi untuk mengganti tema
 */
function toggleTheme() {
    const htmlElement = document.documentElement;
    const isLightMode = htmlElement.classList.toggle('light_mode');
    
    // Simpan preferensi di localStorage
    const theme = isLightMode ? 'light' : 'dark';
    localStorage.setItem('theme', theme);

    // Update teks tombol
    if (isLightMode) {
        if (themeToggleText) themeToggleText.textContent = 'Gelap';
        if (mobileThemeToggleText) mobileThemeToggleText.textContent = 'Gelap';
    } else {
        if (themeToggleText) themeToggleText.textContent = 'Terang';
        if (mobileThemeToggleText) mobileThemeToggleText.textContent = 'Terang';
    }
}

// Logika Hamburger Menu (Mobile)
if (hamburgerMenu) {
    hamburgerMenu.addEventListener('click', () => {
        if (mobileMenu) mobileMenu.classList.add('active');
    });
}

if (closeMenuButton) {
    closeMenuButton.addEventListener('click', () => {
        if (mobileMenu) mobileMenu.classList.remove('active');
    });
}

// Event listener tema
if (themeToggleButton) themeToggleButton.addEventListener('click', toggleTheme);
if (mobileThemeToggleButton) mobileThemeToggleButton.addEventListener('click', toggleTheme);


// ===================================
// 3. LOGIKA LOGIN SYSTEM & USER DATA (Fokus 1x Login & 1x Ganti Pass)
// ===================================

// Kunci di localStorage untuk data akun (PERSISTEN, TIDAK DIHAPUS SAAT LOGOUT)
const USER_ACCOUNT_KEY = 'chat_user_account'; 
// Kunci di localStorage untuk status sesi (DIHAPUS SAAT LOGOUT)
const SESSION_STATUS_KEY = 'chat_session_active';

/**
 * Mendapatkan data akun user dari localStorage (Username, Password, canChangePass)
 */
function getLocalAccountData() {
    const userDataJson = localStorage.getItem(USER_ACCOUNT_KEY);
    return userDataJson ? JSON.parse(userDataJson) : null;
}

/**
 * Menyimpan data akun user ke localStorage
 */
function saveLocalAccountData(data) {
    localStorage.setItem(USER_ACCOUNT_KEY, JSON.stringify(data));
}

/**
 * Menyimpan status sesi login
 */
function saveSessionStatus(isActive) {
    if (isActive) {
        localStorage.setItem(SESSION_STATUS_KEY, 'true');
    } else {
        localStorage.removeItem(SESSION_STATUS_KEY);
    }
}

/**
 * Memeriksa status sesi login
 */
function isSessionActive() {
    return localStorage.getItem(SESSION_STATUS_KEY) === 'true';
}


/**
 * Menampilkan UI chatroom utama setelah autentikasi sukses.
 */
function showChatroomUI(username) {
    // 1. Update UI dengan nama user
    if (displayUsername) displayUsername.textContent = username;
    if (mobileDisplayUsername) mobileDisplayUsername.textContent = username;

    // 2. Tampilkan chatroom (fade in)
    if (chatroomContainer) {
        chatroomContainer.classList.remove('hidden_content');
        chatroomContainer.style.opacity = 1;
    }

    // 3. Memulai fitur-fitur chatroom
    initializeChatroomFeatures();

    // 4. Scroll ke bawah
    setTimeout(scrollToBottom, 300); 
}


/**
 * Logika autentikasi dan penyimpanan data user (1x pendaftaran, 1x ganti password)
 */
function handleLogin() {
    if (isProcessingLogin) return;
    isProcessingLogin = true;
    if (errorMessage) errorMessage.textContent = '';
    
    // Nonaktifkan tombol selama proses
    if (loginButton) loginButton.disabled = true;

    const inputUsername = usernameInput.value.trim();
    const inputPassword = passwordInput.value.trim();

    if (!inputUsername || !inputPassword) {
        if (errorMessage) errorMessage.textContent = 'Nama dan Password tidak boleh kosong.';
        isProcessingLogin = false;
        if (loginButton) loginButton.disabled = false;
        return;
    }

    const localAccount = getLocalAccountData();

    if (!localAccount) {
        // --- CASE 1: Belum Pernah Login/Daftar (DAFTAR PERTAMA KALI - HANYA 1X) ---
        currentUser = {
            username: inputUsername,
            password: inputPassword,
            canChangePass: true // Bisa ganti password 1x
        };
        saveLocalAccountData(currentUser); // Simpan AKUN
        saveSessionStatus(true); // Simpan SESI
        
        if (loginPopupOverlay) loginPopupOverlay.classList.add('hidden');
        showChatroomUI(currentUser.username); // Langsung tampilkan UI chat
        console.log("Pendaftaran pertama berhasil.");

    } else if (localAccount.username === inputUsername && localAccount.password === inputPassword) {
        // --- CASE 2: Login Berhasil (Data Cocok) ---
        currentUser = localAccount;
        saveSessionStatus(true); // Simpan SESI
        
        if (loginPopupOverlay) loginPopupOverlay.classList.add('hidden');
        showChatroomUI(currentUser.username); // Langsung tampilkan UI chat
        console.log("Login berhasil.");

    } else {
        // --- CASE 3: Gagal Login (Data Tidak Cocok) ---
        if (errorMessage) errorMessage.textContent = 'Nama pengguna atau Password salah.';
        console.log("Login gagal: Data tidak cocok.");
    }
    
    isProcessingLogin = false;
    if (loginButton) loginButton.disabled = false;
    // Panggil ini untuk memastikan tombol ganti pass tersembunyi/terlihat
    updateChangePassButtonVisibility();
}

/**
 * Menangani perubahan password (Hanya 1x)
 */
function handlePasswordChange() {
    // Kunci Utama: Hanya bisa ganti jika canChangePass adalah true
    if (!currentUser || !currentUser.canChangePass) return; 
    
    // Nonaktifkan tombol selama proses
    if (savePasswordButton) savePasswordButton.disabled = true;

    const newPass = newPasswordInput.value.trim();
    if (passwordErrorMessage) passwordErrorMessage.textContent = '';

    if (!newPass || newPass.length < 4) {
        if (passwordErrorMessage) passwordErrorMessage.textContent = 'Password baru minimal 4 karakter.';
        if (savePasswordButton) savePasswordButton.disabled = false;
        return;
    }

    // --- LOGIKA PENGUNCIAAN ---
    currentUser.password = newPass;
    currentUser.canChangePass = false; // SET FALSE: Tidak bisa diubah lagi!

    // Update di localStorage (Menggunakan kunci AKUN)
    saveLocalAccountData(currentUser);

    // Sembunyikan popup dan berikan notifikasi
    if (passwordPopupOverlay) passwordPopupOverlay.classList.add('hidden');
    updateChangePassButtonVisibility(); // Sembunyikan tombol
    
    // Memberikan feedback ke user
    alert('Password berhasil diubah. Anda tidak bisa mengubahnya lagi.');
    if (savePasswordButton) savePasswordButton.disabled = false;
}


/**
 * Mengupdate status tombol ganti password (Hanya tampil jika canChangePass: true)
 */
function updateChangePassButtonVisibility() {
    // Ambil semua tombol dengan kelas change_pass_btn
    const allChangePassButtons = document.querySelectorAll('.change_pass_btn');
    if (currentUser && currentUser.canChangePass) {
        // Jika BISA ganti password (canChangePass: true)
        allChangePassButtons.forEach(btn => btn.classList.remove('hidden'));
    } else {
        // Jika TIDAK BISA ganti password (canChangePass: false atau currentUser null)
        allChangePassButtons.forEach(btn => btn.classList.add('hidden'));
    }
}

// Logika Tampilkan Popup Ganti Password
document.querySelectorAll('.change_pass_btn').forEach(btn => {
    btn.addEventListener('click', () => {
        if (currentUser && currentUser.canChangePass) {
            if (newPasswordInput) newPasswordInput.value = '';
            if (passwordErrorMessage) passwordErrorMessage.textContent = '';
            if (mobileMenu) mobileMenu.classList.remove('active'); // Tutup menu mobile jika ada
            if (passwordPopupOverlay) passwordPopupOverlay.classList.remove('hidden');
            if (newPasswordInput) newPasswordInput.focus();
        }
    });
});

// Logika Batal Ganti Password
if (cancelPasswordButton) {
    cancelPasswordButton.addEventListener('click', () => {
        if (passwordPopupOverlay) passwordPopupOverlay.classList.add('hidden');
    });
}

// Logika Simpan Password Baru
if (savePasswordButton) savePasswordButton.addEventListener('click', handlePasswordChange);
if (newPasswordInput) {
    newPasswordInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handlePasswordChange();
    });
}


/**
 * Logika Logout: MENGHAPUS SESI LOGIN
 */
function handleLogout() {
    // Menghapus status sesi, sehingga user harus login lagi.
    saveSessionStatus(false); 
    currentUser = null;
    // PENTING: Data AKUN (USER_ACCOUNT_KEY) TIDAK DIHAPUS,
    // agar fungsionalitas "buat akun 1x" tetap terjaga.
    
    // Arahkan ke halaman utama
    window.location.href = 'index.html'; 
}

// Event Listeners Login
if (loginButton) loginButton.addEventListener('click', handleLogin);
if (passwordInput) {
    passwordInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleLogin();
    });
}
if (document.getElementById('logout_button')) document.getElementById('logout_button').addEventListener('click', handleLogout);
if (document.getElementById('mobile_logout_button')) document.getElementById('mobile_logout_button').addEventListener('click', handleLogout);

// ===================================
// 4. FIREBASE CRUD & REALTIME CHAT
// ===================================

/**
 * Mengubah objek pesan menjadi elemen HTML.
 */
function createMessageBubble(key, messageData) {
    const isMyMessage = currentUser && messageData.senderId === currentUser.username;
    const isDeleted = messageData.isDeleted === true;

    // Tentukan teks yang akan ditampilkan
    let displayedText = messageData.text || "";
    if (isDeleted) {
        displayedText = isMyMessage ? "Anda telah menghapus pesan ini." : `${messageData.senderId} telah menghapus pesan ini.`;
    }
    
    const bubble = document.createElement('div');
    bubble.className = `message_bubble ${isMyMessage ? 'my_message' : ''}`;
    bubble.setAttribute('data-id', key);
    bubble.setAttribute('data-sender', messageData.senderId);
    bubble.setAttribute('data-text', displayedText); // Simpan teks yang ditampilkan
    
    // Gunakan teks asli untuk quote, jika pesan tidak terhapus
    const originalTextForQuote = messageData.text; 

    let htmlContent = '';

    // Tambahkan quote jika ada pesan yang dibalas DAN pesan belum terhapus
    if (!isDeleted && messageData.replyToId && messageData.replyToSender && messageData.replyToText) {
        htmlContent += `
            <div class="reply_quote">
                <span class="quote_sender">${messageData.replyToSender}</span>
                <span class="quote_text">${messageData.replyToText}</span>
            </div>
        `;
    }

    // Konten pesan utama
    const safeText = displayedText.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    
    // Tampilkan sender hanya jika pesan belum terhapus
    if (!isDeleted) {
        htmlContent += `<span class="message_sender">${messageData.senderId}</span>`;
    }

    // Pesan terhapus tidak bisa di-reply, jadi tidak perlu listener click
    if (isDeleted) {
        htmlContent += `
            <p class="message_text">${safeText}</p>
            <span class="message_time">${new Date(messageData.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        `;
    } else {
        htmlContent += `
            <p class="message_text">${safeText.replace(/\n/g, '<br>')}</p>
            <span class="message_time">${new Date(messageData.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        `;
    }


    // Tambahkan tombol hapus jika pesan milik sendiri dan BELUM terhapus
    if (isMyMessage && !isDeleted) {
        htmlContent += `<button class="delete_button" onclick="deleteMessage('${key}')">X</button>`;
    }

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message_content';
    if (isDeleted) {
        contentDiv.classList.add('deleted'); // Tambahkan kelas deleted untuk style khusus
    }
    contentDiv.innerHTML = htmlContent;

    // Listener untuk fitur reply (klik bubble pesan) - Hanya jika belum terhapus
    if (!isDeleted) {
        contentDiv.addEventListener('click', (e) => {
            // Cegah klik reply jika klik tombol hapus
            if (e.target.classList.contains('delete_button')) return;
            // Gunakan teks asli saat setReply agar quote akurat
            setReply(key, messageData.senderId, originalTextForQuote); 
        });
    }

    bubble.appendChild(contentDiv);
    return bubble;
}

/**
 * Menampilkan antrian pesan baru dengan animasi satu per satu.
 */
function animateNewMessages() {
    // Hanya menganimasikan pesan jika chatroom sudah muncul
    if (chatroomContainer && chatroomContainer.classList.contains('hidden_content')) return;

    if (messageQueue.length === 0) return;

    const key = messageQueue.shift();
    const messageElement = messageListContainer ? messageListContainer.querySelector(`.message_bubble[data-id="${key}"]`) : null;
    
    if (messageElement && !messageElement.classList.contains('show')) {
        messageElement.classList.add('show');
        renderedMessageKeys.add(key);
    }
    
    // Panggil lagi untuk pesan berikutnya dalam antrian
    setTimeout(animateNewMessages, 50); // Delay kecil
}


/**
 * Handler Realtime Database (addChild, changed, removed)
 */
function listenForMessages() {
    if (!messagesRef || !messageListContainer) return;
    
    // Fungsi utilitas untuk mengganti/memperbarui elemen pesan di DOM
    function updateMessageInDOM(key, data, isNew = false) {
        const existingElement = messageListContainer.querySelector(`[data-id="${key}"]`);
        const newBubble = createMessageBubble(key, data);
        
        if (existingElement) {
            // Ganti elemen lama dengan yang baru (child_changed)
            existingElement.replaceWith(newBubble);
            // Tambahkan kelas 'show' jika pesan sudah pernah dimuat
            if (renderedMessageKeys.has(key)) {
                newBubble.classList.add('show');
            }
        } else if (isNew) {
            // Tambahkan pesan baru (child_added)
            messageListContainer.appendChild(newBubble);
            messageQueue.push(key);
            animateNewMessages();
            renderedMessageKeys.add(key); // Tandai sudah dimuat
        }
    }

    // 1. child_added: Pesan baru dimuat (atau pesan lama saat inisialisasi)
    messagesRef.limitToLast(50).on('child_added', (snapshot) => {
        const key = snapshot.key;
        const data = snapshot.val();
        
        // Hanya tambahkan jika belum ada di DOM (diperiksa di dalam updateMessageInDOM)
        updateMessageInDOM(key, data, true);

        // Auto-scroll ke bawah saat ada pesan baru
        const isNearBottom = messageListContainer.scrollHeight - messageListContainer.clientHeight <= messageListContainer.scrollTop + 200;
        if (isNearBottom) {
            scrollToBottom(true);
        }
    });

    // 2. child_changed: Pesan berubah (misal: isDeleted menjadi true)
    messagesRef.on('child_changed', (snapshot) => {
        const key = snapshot.key;
        const data = snapshot.val();
        
        // Perbarui elemen di DOM
        updateMessageInDOM(key, data, false);
    });

    // 3. child_removed: Pesan dihapus total (jika nanti diaktifkan lagi)
    messagesRef.on('child_removed', (snapshot) => {
        const key = snapshot.key;
        const element = messageListContainer.querySelector(`[data-id="${key}"]`);
        if (element) {
            element.remove();
            renderedMessageKeys.delete(key);
        }
    });
}

/**
 * Mengirim pesan baru ke Firebase.
 */
function sendMessage() {
    const text = messageInput.value.trim();
    if (!text || !currentUser || !messagesRef) return;
    
    // Nonaktifkan tombol sementara
    if (sendButton) sendButton.disabled = true;

    const newMessage = {
        senderId: currentUser.username,
        text: text,
        timestamp: firebase.database.ServerValue.TIMESTAMP, // Gunakan ServerValue untuk waktu akurat
        isDeleted: false, // Status awal
        replyToId: replyToMessageId || null,
        replyToSender: null,
        replyToText: null
    };

    // Jika sedang me-reply, tambahkan detail pesan yang dibalas
    if (replyToMessageId && messageListContainer) {
        const repliedElement = messageListContainer.querySelector(`[data-id="${replyToMessageId}"]`);
        if (repliedElement) {
            newMessage.replyToSender = repliedElement.getAttribute('data-sender');
            newMessage.replyToText = repliedElement.getAttribute('data-text');
        }
    }

    messagesRef.push(newMessage)
        .then(() => {
            if (messageInput) messageInput.value = ''; // Kosongkan input
            resetMessageInputHeight(); // Reset tinggi input setelah kirim
            cancelReply(); // Batalkan status reply
        })
        .catch(error => console.error("Gagal mengirim pesan:", error))
        .finally(() => {
            if (sendButton) sendButton.disabled = false; // Aktifkan kembali
        });
}

/**
 * Fungsi untuk menghapus pesan (dieksekusi dari tombol di bubble)
 * Ini akan MENGUBAH STATUS pesan menjadi TERHAPUS, bukan menghapus dari DB.
 */
function deleteMessage(key) {
    if (!currentUser || !messagesRef) return;
    
    console.log(`Mencoba mengubah status pesan ${key} menjadi terhapus oleh ${currentUser.username}`);
    
    messagesRef.child(key).update({
        isDeleted: true,
        // Hapus teks pesan (opsional, tapi aman)
        text: 'Pesan telah dihapus.' 
    })
    .then(() => {
        console.log(`Status pesan ${key} berhasil diubah menjadi terhapus.`);
        // Batalkan status reply jika pesan yang dihapus sedang di-reply
        if (replyToMessageId === key) {
            cancelReply();
        }
    })
    .catch(error => console.error("Gagal mengubah status pesan:", error));
}

// Buat fungsi ini tersedia secara global agar bisa dipanggil dari HTML
window.deleteMessage = deleteMessage; 

// Event Listener Kirim Pesan
if (sendButton) sendButton.addEventListener('click', sendMessage);

// ===================================
// 5. FITUR TEXTAREA AUTO-RESIZE (BARU)
// ===================================

/**
 * Menyesuaikan tinggi textarea agar sesuai dengan konten.
 */
function autoResizeMessageInput() {
    if (!messageInput) return;
    
    // Reset tinggi ke minimum agar scrollHeight dihitung dengan benar
    messageInput.style.height = 'auto'; 

    // Hitung tinggi yang dibutuhkan dan batasi maksimum 200px (sesuai CSS max-height)
    const newHeight = Math.min(messageInput.scrollHeight, 200); 
    
    messageInput.style.height = newHeight + 'px';
    
    // Scroll ke bawah saat mengetik jika input membesar
    scrollToBottom(false); 
}

/**
 * Mereset tinggi input kembali ke baris 1 setelah pesan dikirim.
 */
function resetMessageInputHeight() {
    if (!messageInput) return;
    messageInput.style.height = '45px'; // Set kembali ke min-height yang ada di CSS
}

// Event Listener untuk Auto-Resize saat user mengetik
if (messageInput) {
    messageInput.addEventListener('input', autoResizeMessageInput);

    // Menangani Enter: Shift + Enter untuk kirim, Enter sendiri untuk turun baris (default textarea)
    messageInput.addEventListener('keydown', (e) => {
        // Jika user menekan ENTER tanpa menekan SHIFT
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault(); // Mencegah Enter default (turun baris)
            
            // Panggil fungsi kirim pesan
            sendMessage();
        }
        // Jika user menekan SHIFT + ENTER, biarkan default (turun baris)
    });
}


// ===================================
// 6. FITUR REPLY & SCROLL
// ===================================

/**
 * Mengatur status reply.
 */
function setReply(key, sender, text) {
    // Pastikan tidak me-reply pesan terhapus
    if (text === 'Pesan telah dihapus.') return; 
    
    replyToMessageId = key;
    if (replyBar) replyBar.classList.remove('hidden');
    
    // Batasi teks quote agar tidak terlalu panjang
    let quoteText = `${sender}: ${text}`;
    if (repliedMessageText) repliedMessageText.textContent = quoteText;
    if (messageInput) messageInput.focus(); // Fokus ke input setelah memilih reply
}

/**
 * Membatalkan status reply.
 */
function cancelReply() {
    replyToMessageId = null;
    if (replyBar) replyBar.classList.add('hidden');
    if (repliedMessageText) repliedMessageText.textContent = '';
}

if (cancelReplyButton) cancelReplyButton.addEventListener('click', cancelReply);

/**
 * Scroll ke bawah area pesan.
 */
function scrollToBottom(animate = false) {
    const container = messageListContainer;
    
    // Cek dulu apakah container sudah ada
    if (!container) return; 

    // Scroll ke bagian bawah parent element (chat_main)
    const chatMain = document.querySelector('.chat_main');
    if (chatMain) {
        if (animate) {
            chatMain.scrollTo({
                top: chatMain.scrollHeight,
                behavior: 'smooth'
            });
        } else {
            chatMain.scrollTop = chatMain.scrollHeight;
        }
    }
}


// ===================================
// 7. INITIALIZATION
// ===================================

/**
 * Memulai fitur chatroom setelah user terautentikasi (via local storage/login)
 */
function initializeChatroomFeatures() {
    // 1. Inisialisasi Firebase (jika belum)
    if (!initializeFirebase()) {
        console.error("Fitur chat tidak dapat dimulai karena inisialisasi Firebase gagal.");
        return; 
    }
    
    // 2. Tampilkan username
    if (displayUsername) displayUsername.textContent = currentUser.username;
    if (mobileDisplayUsername) mobileDisplayUsername.textContent = currentUser.username;
    
    // 3. Update visibility tombol ganti password
    updateChangePassButtonVisibility();
    
    // 4. Mulai mendengarkan pesan dari Firebase
    listenForMessages();
}

/**
 * Pengecekan saat halaman dimuat
 */
document.addEventListener('DOMContentLoaded', () => {
    applyThemeOnLoad(); // Terapkan tema
    
    // Coba inisialisasi Firebase di awal, untuk menangkap error konfigurasi lebih awal
    initializeFirebase();

    const localAccount = getLocalAccountData();
    const sessionActive = isSessionActive(); // Periksa status sesi

    if (localAccount && sessionActive) {
        // --- CASE A: Akun ada DAN Sesi Aktif ---
        // Langsung masuk ke chatroom
        currentUser = localAccount;
        if (loginPopupOverlay) loginPopupOverlay.classList.add('hidden');
        showChatroomUI(currentUser.username);
        
    } else if (localAccount && !sessionActive) {
        // --- CASE B: Akun ada TAPI Sesi TIDAK Aktif (setelah logout) ---
        // Tampilkan login screen, tapi isi otomatis username
        currentUser = null;
        if (loginPopupOverlay) loginPopupOverlay.classList.remove('hidden');
        if (usernameInput) usernameInput.value = localAccount.username; // Isi username otomatis
        if (passwordInput) passwordInput.focus();
        
    } else {
        // --- CASE C: Akun tidak ada ---
        // Tampilkan login screen (Ini akan memicu pendaftaran 1x)
        currentUser = null;
        if (loginPopupOverlay) loginPopupOverlay.classList.remove('hidden');
        if (usernameInput) usernameInput.focus();
    }
});