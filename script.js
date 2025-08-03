document.addEventListener('DOMContentLoaded', () => {
    // Pastikan variabel auth dan db tersedia dari skrip di HTML
    const auth = firebase.auth();
    const db = firebase.firestore();

    const currentPage = window.location.pathname.split("/").pop();

    // LOGIKA TEMA TETAP MENGGUNAKAN LOCALSTORAGE (Ini tidak apa-apa)
    const darkModeToggle = document.getElementById('dark-mode-toggle');
    if (darkModeToggle) { darkModeToggle.addEventListener('click', () => { document.body.classList.toggle('dark-mode'); const icon = darkModeToggle.querySelector('i'); if (document.body.classList.contains('dark-mode')) { icon.classList.remove('fa-moon'); icon.classList.add('fa-sun'); localStorage.setItem('theme', 'dark'); } else { icon.classList.remove('fa-sun'); icon.classList.add('fa-moon'); localStorage.setItem('theme', 'light'); } }); }
    if (localStorage.getItem('theme') === 'dark') { document.body.classList.add('dark-mode'); if(darkModeToggle) { const icon = darkModeToggle.querySelector('i'); icon.classList.remove('fa-moon'); icon.classList.add('fa-sun'); } }

    // ===================================================================
    //   LOGIKA HALAMAN LOGIN & REGISTER (FIREBASE)
    // ===================================================================
    if (currentPage === 'index.html' || currentPage === '') {
        document.body.classList.add('login-body');
        auth.onAuthStateChanged(user => { if (user) window.location.href = 'dashboard.html'; });

        const loginFormContainer = document.getElementById('login-form-container');
        const registerFormContainer = document.getElementById('register-form-container');
        const showRegisterLink = document.getElementById('show-register');
        const showLoginLink = document.getElementById('show-login');
        showRegisterLink.addEventListener('click', (e) => { e.preventDefault(); loginFormContainer.classList.add('hidden'); registerFormContainer.classList.remove('hidden'); });
        showLoginLink.addEventListener('click', (e) => { e.preventDefault(); registerFormContainer.classList.add('hidden'); loginFormContainer.classList.remove('hidden'); });
        
        const registerForm = document.getElementById('register-form');
        registerForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('register-name').value.trim();
            const email = document.getElementById('register-email').value.trim();
            const password = document.getElementById('register-password').value.trim();
            if (!name || !email || !password) { alert('Semua field harus diisi!'); return; }
            auth.createUserWithEmailAndPassword(email, password)
                .then(userCredential => db.collection('users').doc(userCredential.user.uid).set({ name: name, email: email, role: 'Kasir' }))
                .then(() => { alert('Registrasi berhasil! Silakan login.'); showLoginLink.click(); registerForm.reset(); })
                .catch(error => alert('Gagal mendaftar: ' + error.message));
        });

        const loginForm = document.getElementById('login-form');
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value.trim();
            auth.signInWithEmailAndPassword(email, password).catch(error => alert('Email atau password salah!'));
        });
    }

    // ===================================================================
    //   LOGIKA HALAMAN DASHBOARD (FIREBASE)
    // ===================================================================
    if (currentPage === 'dashboard.html') {
        document.body.classList.remove('login-body');

        let loggedInUser; 
        let unsubscribeListeners = []; // Array untuk menyimpan semua listener agar bisa dimatikan saat logout

        auth.onAuthStateChanged(user => {
            if (user) {
                const userDocRef = db.collection('users').doc(user.uid);
                const userListener = userDocRef.onSnapshot(doc => { // Mendengarkan perubahan pada data user (misal: role berubah)
                    if (doc.exists) {
                        loggedInUser = { uid: user.uid, ...doc.data() };
                        // Hentikan listener lama sebelum memulai yang baru untuk mencegah duplikasi
                        unsubscribeListeners.forEach(unsub => unsub());
                        unsubscribeListeners = [];
                        initializeDashboard(loggedInUser); 
                    } else {
                        alert('Data pengguna tidak ditemukan!');
                        auth.signOut();
                    }
                }, error => {
                    console.error("Error fetching user data:", error);
                    alert("Gagal memuat data pengguna.");
                    auth.signOut();
                });
                unsubscribeListeners.push(userListener); // Simpan listener ini
            } else {
                unsubscribeListeners.forEach(unsub => unsub()); // Hentikan semua listener saat logout
                window.location.href = 'index.html';
            }
        });

        const initializeDashboard = (currentUser) => {
            document.getElementById('welcome-user').textContent = ` ${currentUser.name} | ${currentUser.role} | `;
            const userRole = currentUser.role;
            const canManageUsers = ['Master', 'Leader', 'CS Line', 'CS Chat', 'Kapten'].includes(userRole);
            const canManageBusinessData = ['Master', 'Leader', 'CS Line', 'CS Chat', 'Kapten'].includes(userRole);
            const canDeleteAllErrors = ['Master', 'Leader', 'CS Line'].includes(userRole);

            if (!canManageUsers) { document.querySelectorAll('.admin-only').forEach(el => el.style.display = 'none'); }
            if (!canManageBusinessData) { document.querySelectorAll('.business-admin-only').forEach(el => el.style.display = 'none'); }
            
            const navLinks = document.querySelectorAll('.sidebar nav li');
            const pages = document.querySelectorAll('.page');
            const pageTitle = document.getElementById('page-title');
            navLinks.forEach(link => { link.addEventListener('click', () => { if(link.style.display === 'none') return; navLinks.forEach(l => l.classList.remove('active')); link.classList.add('active'); const pageId = link.getAttribute('data-page'); pages.forEach(p => p.classList.remove('active')); document.getElementById(pageId).classList.add('active'); pageTitle.textContent = link.textContent.trim(); }); });

            // Panggil semua fungsi render yang sekarang sudah real-time
            renderStaffTable();
            renderKesalahanTable();
            renderPoinStaffTable();
            updateDashboardStats();
            if (canManageUsers) renderUsersTable();
        };

        document.getElementById('logout-button').addEventListener('click', () => auth.signOut());
        const modalContainer = document.getElementById('modal-container');
        const openModal = (modalId) => { modalContainer.style.display = 'flex'; document.querySelectorAll('.modal-content').forEach(m=>m.style.display='none'); document.getElementById(modalId).style.display = 'block'; };
        const closeModal = () => { modalContainer.style.display = 'none'; };
        document.querySelectorAll('.close-btn').forEach(btn => btn.addEventListener('click', closeModal));
        modalContainer.addEventListener('click', (e) => { if (e.target === modalContainer) closeModal(); });
        const calculateWorkDuration = (startDateString) => { if (!startDateString) return '-'; const startDate = new Date(startDateString); if (isNaN(startDate.getTime())) return startDateString; const currentDate = new Date(); if (startDate > currentDate) return 'Belum Mulai'; let totalMonths = (currentDate.getFullYear() - startDate.getFullYear()) * 12; totalMonths -= startDate.getMonth(); totalMonths += currentDate.getMonth(); if (currentDate.getDate() < startDate.getDate()) totalMonths--; if (totalMonths < 0) totalMonths = 0; const years = Math.floor(totalMonths / 12); const months = totalMonths % 12; let result = ''; if (years > 0) result += `${years} tahun`; if (months > 0) { if (result !== '') result += ', '; result += `${months} bulan`; } if (result === '') { const diffTime = Math.abs(currentDate - startDate); const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); return `${diffDays} hari`; } return result; };
        
        const staffForm = document.getElementById('staff-form');
        document.getElementById('add-staff-btn').addEventListener('click', () => { staffForm.reset(); document.getElementById('staff-id').value = ''; document.getElementById('staff-modal-title').textContent = 'Tambah Staff Baru'; openModal('staff-modal'); });
        staffForm.addEventListener('submit', (e) => { e.preventDefault(); const staffId = document.getElementById('staff-id').value || `staff-${Date.now()}`; const staffData = { nama: document.getElementById('staff-nama').value, passport: document.getElementById('staff-passport').value, email: document.getElementById('staff-email').value, peran: document.getElementById('staff-peran').value, masakerja: document.getElementById('staff-masakerja').value, tgllahir: document.getElementById('staff-tgllahir').value, }; db.collection('staff').doc(staffId).set(staffData, { merge: true }).then(() => closeModal()).catch(error => console.error("Error saving staff: ", error)); });
        
        // [REAL-TIME UPDATE] Fungsi ini sekarang menggunakan onSnapshot
        window.renderStaffTable = () => {
            const staffListener = db.collection('staff').onSnapshot(querySnapshot => {
                const staffTableBody = document.getElementById('staff-table-body');
                staffTableBody.innerHTML = '<tr><td colspan="7">Memuat data...</td></tr>'; // Indikator loading
                if (querySnapshot.empty) {
                    staffTableBody.innerHTML = '<tr><td colspan="7">Belum ada data staff.</td></tr>';
                    return;
                }
                staffTableBody.innerHTML = '';
                const currentMonth = new Date().getMonth();
                querySnapshot.forEach(doc => {
                    const staff = { id: doc.id, ...doc.data() };
                    const row = document.createElement('tr');
                    if (staff.tgllahir) { const birthDate = new Date(staff.tgllahir); if (!isNaN(birthDate.getTime()) && birthDate.getMonth() === currentMonth) row.classList.add('birthday-alert'); }
                    const workDuration = calculateWorkDuration(staff.masakerja);
                    row.innerHTML = `<td>${staff.nama}</td><td>${staff.passport}</td><td>${staff.email}</td><td>${staff.peran}</td><td>${workDuration}</td><td>${staff.tgllahir || '-'}</td><td><button class="edit-btn" onclick="editStaff('${staff.id}')"><i class="fas fa-edit"></i> Edit</button></td>`;
                    staffTableBody.appendChild(row);
                });
            });
            unsubscribeListeners.push(staffListener); // Simpan listener untuk dihentikan saat logout
        };

        window.editStaff = (staffId) => { db.collection('staff').doc(staffId).get().then(doc => { if (doc.exists) { const staff = doc.data(); document.getElementById('staff-id').value = doc.id; document.getElementById('staff-nama').value = staff.nama; document.getElementById('staff-passport').value = staff.passport; document.getElementById('staff-email').value = staff.email; document.getElementById('staff-peran').value = staff.peran; document.getElementById('staff-masakerja').value = staff.masakerja; document.getElementById('staff-tgllahir').value = staff.tgllahir; document.getElementById('staff-modal-title').textContent = 'Edit Data Staff'; openModal('staff-modal'); } }); };
        
        const kesalahanForm = document.getElementById('kesalahan-form');
        document.getElementById('add-kesalahan-btn').addEventListener('click', () => { kesalahanForm.reset(); openModal('kesalahan-modal'); });
        kesalahanForm.addEventListener('submit', (e) => { e.preventDefault(); const noteText = document.getElementById('laporan-note').value; const jenisKesalahan = document.getElementById('kesalahan-jenis').value; const parsedData = parseLaporanFromNote(noteText); let poin = 0; if (jenisKesalahan === 'DEPOSIT') poin = 0.25; else if (jenisKesalahan === 'WITHDRAW' || jenisKesalahan === 'TELAT') poin = 1; const laporan = { staffNama: parsedData.staffNama, perihal: parsedData.perihal, jenis: jenisKesalahan, poin: poin, tanggal: new Date(), keteranganLengkap: parsedData.fullText }; db.collection('kesalahan').add(laporan).then(() => closeModal()).catch(error => console.error("Error adding report: ", error)); });
        
        // [REAL-TIME UPDATE] Fungsi ini sekarang menggunakan onSnapshot
        window.renderKesalahanTable = () => {
            const kesalahanListener = db.collection('kesalahan').orderBy('tanggal', 'desc').onSnapshot(querySnapshot => {
                const kesalahanTableBody = document.getElementById('kesalahan-table-body');
                kesalahanTableBody.innerHTML = '<tr><td colspan="4">Memuat data...</td></tr>';
                if (querySnapshot.empty) {
                    kesalahanTableBody.innerHTML = '<tr><td colspan="4">Belum ada laporan kesalahan.</td></tr>';
                    return;
                }
                kesalahanTableBody.innerHTML = '';
                querySnapshot.forEach(doc => {
                    const laporan = { id: doc.id, ...doc.data() };
                    const tgl = laporan.tanggal.toDate().toLocaleDateString('id-ID');
                    const row = document.createElement('tr');
                    row.innerHTML = `<td>${laporan.staffNama}</td><td>${laporan.perihal}</td><td>${tgl}</td><td><div style="display: flex; justify-content: center; gap: 10px;"><button class="edit-btn" onclick="showDetail('${laporan.id}')">Lihat Note</button><button class="edit-btn" onclick="editKesalahan('${laporan.id}')">Edit</button></div></td>`;
                    kesalahanTableBody.appendChild(row);
                });
            });
            unsubscribeListeners.push(kesalahanListener);
        };
        
        window.showDetail = (laporanId) => { db.collection('kesalahan').doc(laporanId).get().then(doc => { if (doc.exists) { document.getElementById('detail-content').textContent = doc.data().keteranganLengkap; openModal('detail-modal'); } }); };
        const parseLaporanFromNote = (text) => { const lines = text.split('\n'); const data = { staffNama: 'Tidak ditemukan', perihal: 'Tidak ditemukan', fullText: text }; lines.forEach(line => { const trimmedLine = line.trim(); if (trimmedLine.match(/^staff\s*:/i)) data.staffNama = trimmedLine.split(':')[1].trim(); if (trimmedLine.match(/^perihal\s*:/i)) data.perihal = trimmedLine.split(':')[1].trim(); }); return data; };
        
        // [REAL-TIME UPDATE] Fungsi ini sekarang menggunakan onSnapshot
        window.renderUsersTable = () => {
            const usersListener = db.collection('users').onSnapshot(querySnapshot => {
                const usersTableBody = document.getElementById('users-table-body');
                usersTableBody.innerHTML = '';
                querySnapshot.forEach(doc => {
                    const user = { id: doc.id, ...doc.data() };
                    const row = document.createElement('tr');
                    const canEdit = user.id !== loggedInUser.uid;
                    const actionCell = canEdit ? `<td><button class="edit-btn" onclick="editUser('${user.id}')"><i class="fas fa-edit"></i> Edit</button></td>` : '<td>-</td>';
                    row.innerHTML = `<td>${user.name}</td><td>${user.email}</td><td><span style="color: #28a745;">Aktif</span></td><td>${user.role}</td>${actionCell}`;
                    usersTableBody.appendChild(row);
                });
            });
            unsubscribeListeners.push(usersListener);
        };

        window.editUser = (userId) => { db.collection('users').doc(userId).get().then(doc => { if (doc.exists) { const user = doc.data(); document.getElementById('user-id-edit').value = doc.id; document.getElementById('user-nama-edit').value = user.name; document.getElementById('user-role-edit').value = user.role; openModal('user-modal'); } }); };
        const userForm = document.getElementById('user-form');
        userForm.addEventListener('submit', (e) => { e.preventDefault(); const userId = document.getElementById('user-id-edit').value; const newName = document.getElementById('user-nama-edit').value.trim(); const newRole = document.getElementById('user-role-edit').value; db.collection('users').doc(userId).update({ name: newName, role: newRole }).then(() => closeModal()).catch(error => console.error("Error updating user: ", error)); });

        const settingsButton = document.getElementById('settings-button');
        if(settingsButton) settingsButton.addEventListener('click', () => { document.getElementById('settings-nama').value = loggedInUser.name; document.getElementById('settings-password').value = ''; document.getElementById('settings-password-confirm').value = ''; openModal('settings-modal'); });
        const settingsForm = document.getElementById('settings-form');
        if(settingsForm) settingsForm.addEventListener('submit', (e) => { e.preventDefault(); const newName = document.getElementById('settings-nama').value.trim(); const newPassword = document.getElementById('settings-password').value; const confirmPassword = document.getElementById('settings-password-confirm').value; if (!newName) { alert('Nama tidak boleh kosong.'); return; } const updateNamePromise = db.collection('users').doc(loggedInUser.uid).update({ name: newName }); let updatePasswordPromise = Promise.resolve(); if (newPassword) { if (newPassword !== confirmPassword) { alert('Password tidak cocok!'); return; } const user = auth.currentUser; updatePasswordPromise = user.updatePassword(newPassword); } Promise.all([updateNamePromise, updatePasswordPromise]).then(() => { alert('Pengaturan akun berhasil disimpan.'); closeModal(); }).catch(error => alert('Gagal memperbarui akun: ' + error.message)); });
        
        // [REAL-TIME UPDATE] Fungsi ini sekarang mendengarkan perubahan pada DUA koleksi sekaligus.
        const renderPoinStaffTable = () => {
            const staffListener = db.collection('staff').onSnapshot(() => calculateAndRenderPoin());
            const kesalahanListener = db.collection('kesalahan').onSnapshot(() => calculateAndRenderPoin());
            
            async function calculateAndRenderPoin() {
                const staffSnapshot = await db.collection('staff').get();
                const kesalahanSnapshot = await db.collection('kesalahan').get();
                const allStaff = staffSnapshot.docs.map(doc => ({id: doc.id, ...doc.data()}));
                const allKesalahan = kesalahanSnapshot.docs.map(doc => doc.data());
                const poinTableBody = document.getElementById('poin-staff-tbody');
                poinTableBody.innerHTML = '';
                allStaff.forEach(staff => {
                    const kesalahanStaff = allKesalahan.filter(k => k.staffNama.includes(staff.nama));
                    const totalPoin = kesalahanStaff.reduce((sum, k) => sum + parseFloat(k.poin || 0), 0);
                    const row = document.createElement('tr');
                    row.innerHTML = `<td>${staff.nama}</td><td>${staff.passport}</td><td>${staff.peran}</td><td>${totalPoin.toFixed(2)}</td>`;
                    poinTableBody.appendChild(row);
                });
            }
            unsubscribeListeners.push(staffListener, kesalahanListener);
        };

        // [REAL-TIME UPDATE] Fungsi ini sekarang menggunakan onSnapshot
        const updateDashboardStats = () => {
            const statsListener = db.collection('staff').onSnapshot(snapshot => {
                const allStaff = snapshot.docs.map(doc => doc.data());
                document.getElementById('total-staff').textContent = allStaff.length;
                document.getElementById('total-cs').textContent = allStaff.filter(s => s.peran === 'CS').length;
                document.getElementById('total-kapten').textContent = allStaff.filter(s => s.peran === 'Kapten').length;
                document.getElementById('total-kasir').textContent = allStaff.filter(s => s.peran === 'Kasir').length;
            });
            unsubscribeListeners.push(statsListener);
        };
        
        // Fungsi berbahaya, tetap nonaktifkan untuk keamanan
        const resetUsersBtn = document.getElementById('reset-users-btn'); if(resetUsersBtn) resetUsersBtn.addEventListener('click', () => alert('Fungsi ini harus diimplementasikan dengan aman menggunakan Cloud Functions di sisi server.'));
        const deleteAllKesalahanBtn = document.getElementById('delete-all-kesalahan-btn'); if(deleteAllKesalahanBtn) deleteAllKesalahanBtn.addEventListener('click', () => alert('Fungsi ini harus diimplementasikan dengan aman menggunakan Cloud Functions di sisi server.'));
        const exportStaffBtn = document.getElementById('export-staff-btn'); if(exportStaffBtn) exportStaffBtn.addEventListener('click', () => { db.collection('staff').get().then(snapshot => { const allStaff = snapshot.docs.map(doc => doc.data()); if (allStaff.length === 0) { alert('Tidak ada data staff untuk diekspor.'); return; } let csvContent = "NAMA STAFF,JABATAN\n"; allStaff.forEach(staff => { const nama = staff.nama ? `"${staff.nama.replace(/"/g, '""')}"` : ''; const jabatan = staff.peran ? `"${staff.peran.replace(/"/g, '""')}"` : ''; csvContent += [nama, jabatan].join(',') + "\n"; }); csvContent += `\nTOTAL STAFF:,${allStaff.length}\n`; const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }); const link = document.createElement("a"); const url = URL.createObjectURL(blob); link.setAttribute("href", url); link.setAttribute("download", "data_staff_all.csv"); link.style.visibility = 'hidden'; document.body.appendChild(link); link.click(); document.body.removeChild(link); }); });
    }
});