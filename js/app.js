const safeStorage = (() => {
    const mem = {};
    try {
        const testKey = '__pos_storage_test__';
        window.localStorage.setItem(testKey, '1');
        window.localStorage.removeItem(testKey);
        return window.localStorage;
    } catch (e) {
        return {
            getItem: (k) => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
            setItem: (k, v) => { mem[k] = String(v); },
            removeItem: (k) => { delete mem[k]; }
        };
    }
})();

window.addEventListener('error', function(e) {
    const pinScreen = document.getElementById('pin-screen');
    if(pinScreen) pinScreen.style.display = 'none'; 
});

const API_URL = 'https://script.google.com/macros/s/AKfycbzww_iFIEPg3-mGl0RlGapsocynTyin8rNd7r9JGVvWSnnWbRPZGYqzuP3bkdBlvf6wbw/exec';
const MY_SECRET = "My_Super_Secret_Password_999";
const SHOP_PROMPTPAY_ID = "0811147477";

const pwaManager = {
    deferredPrompt: null,
    _initialized: false,

    isStandalone() {
        try {
            return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        } catch (e) {
            return false;
        }
    },

    generateIconDataUrl(size) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // พื้นหลังสีเขียวมรกตของร้าน (#059669 -> #065f46)
        const r = size * 0.22;
        const grad = ctx.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, '#10b981');
        grad.addColorStop(1, '#065f46');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(size - r, 0);
        ctx.quadraticCurveTo(size, 0, size, r);
        ctx.lineTo(size, size - r);
        ctx.quadraticCurveTo(size, size, size - r, size);
        ctx.lineTo(r, size);
        ctx.quadraticCurveTo(0, size, 0, size - r);
        ctx.lineTo(0, r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.closePath();
        ctx.fill();

        // วงกลมสีขาวตรงกลาง
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(size / 2, size * 0.44, size * 0.27, 0, Math.PI * 2);
        ctx.fill();

        // วาดใบไม้สีเขียวมรกตด้านในวงกลม
        ctx.save();
        ctx.translate(size / 2, size * 0.44);
        ctx.rotate(-Math.PI / 6);
        ctx.fillStyle = '#059669';
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.16);
        ctx.quadraticCurveTo(size * 0.15, -size * 0.04, 0, size * 0.16);
        ctx.quadraticCurveTo(-size * 0.15, -size * 0.04, 0, -size * 0.16);
        ctx.closePath();
        ctx.fill();

        // เส้นกลางใบ
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, size * 0.016);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.1);
        ctx.lineTo(0, size * 0.13);
        ctx.stroke();
        ctx.restore();

        // ข้อความ POS ด้านล่าง
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(size * 0.13)}px "Prompt", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('เจ๊เนาว์ POS', size / 2, size * 0.83);

        return canvas.toDataURL('image/png');
    },

    setupManifestAndListeners() {
        if (this._initialized) return;
        this._initialized = true;

        if (this.isStandalone()) return;

        try {
            const needDynamicManifest = window.location.protocol === 'file:' || !document.querySelector('link[rel="manifest"]');
            let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');

            if (!appleIcon || needDynamicManifest) {
                const icon192 = this.generateIconDataUrl(192);
                const icon512 = this.generateIconDataUrl(512);

                if (!appleIcon) {
                    appleIcon = document.createElement('link');
                    appleIcon.rel = 'apple-touch-icon';
                    appleIcon.href = icon192;
                    document.head.appendChild(appleIcon);
                }

                if (needDynamicManifest) {
                    const startUrl = (window.location.href || './').split('#')[0];
                    const manifest = {
                        name: 'ผลไม้ By เจ๊เนาว์ - ระบบจัดการหน้าร้าน',
                        short_name: 'เจ๊เนาว์ POS',
                        description: 'ระบบจัดการหน้าร้าน ผลไม้ By เจ๊เนาว์ ตลาดเมืองใหม่ จ.เชียงใหม่',
                        start_url: startUrl,
                        display: 'standalone',
                        background_color: '#f8fafc',
                        theme_color: '#065f46',
                        icons: [
                            { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
                            { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
                            { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
                            { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
                        ]
                    };
                    const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
                    let manifestLink = document.querySelector('link[rel="manifest"]');
                    if (!manifestLink) {
                        manifestLink = document.createElement('link');
                        manifestLink.rel = 'manifest';
                        document.head.appendChild(manifestLink);
                    }
                    manifestLink.href = URL.createObjectURL(blob);
                }
            }
        } catch (e) {
            console.warn('PWA Manifest setup warning:', e);
        }

        // ดักจับ beforeinstallprompt ตั้งแต่เริ่มโหลดสคริปต์เพื่อไม่ให้พลาดสัญญาณจากเบราว์เซอร์
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            this.deferredPrompt = e;
            this.updateButtonVisibility();
        });

        window.addEventListener('appinstalled', () => {
            this.deferredPrompt = null;
            const btn = document.getElementById('pwa-install-btn');
            if (btn) btn.style.display = 'none';
            if (typeof Swal !== 'undefined') {
                Swal.fire({ icon: 'success', title: 'ติดตั้งแอปสำเร็จ!', timer: 1500, showConfirmButton: false });
            }
        });

        if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
            navigator.serviceWorker.register('./sw.js').catch((err) => {
                console.warn('Service Worker registration warning:', err);
            });
        }
    },

    updateButtonVisibility() {
        const btn = document.getElementById('pwa-install-btn');
        if (!btn) return;
        if (this.isStandalone()) {
            btn.style.display = 'none';
        } else {
            btn.style.display = 'flex';
        }
    },

    init() {
        this.setupManifestAndListeners();
        this.updateButtonVisibility();
    },

    async install() {
        if (this.deferredPrompt) {
            this.deferredPrompt.prompt();
            const { outcome } = await this.deferredPrompt.userChoice;
            if (outcome === 'accepted') {
                const btn = document.getElementById('pwa-install-btn');
                if (btn) btn.style.display = 'none';
            }
            this.deferredPrompt = null;
            return;
        }

        const isFileProtocol = window.location.protocol === 'file:';
        const fileNotice = isFileProtocol
            ? `<div class="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs mb-3 leading-relaxed">
                 <i class="fa-solid fa-triangle-exclamation text-amber-500 mr-1"></i>
                 <b>หมายเหตุ:</b> ขณะนี้เปิดไฟล์ตรงจากเครื่อง (<code>file://</code>) หากต้องการให้เบราว์เซอร์ขึ้นปุ่มติดตั้งแอป PWA อัตโนมัติ ให้นำไฟล์ไปอัปโหลดขึ้นโฮสติ้งที่เป็น <b>HTTPS</b> (เช่น GitHub Pages, Netlify, Firebase) หรือรันผ่าน <code>localhost</code> ครับ
               </div>`
            : '';

        Swal.fire({
            title: 'วิธีติดตั้งแอปลงเครื่อง',
            html: `
                <div class="text-left text-sm space-y-3 text-gray-600 mt-2">
                    ${fileNotice}
                    <div class="p-3.5 bg-emerald-50/70 rounded-xl border border-emerald-100">
                        <p class="font-bold text-emerald-900 mb-1.5"><i class="fa-brands fa-apple mr-1.5 text-gray-800"></i> สำหรับ iPhone / iPad (Safari):</p>
                        <p class="text-xs text-gray-700 leading-relaxed">
                            1. แตะปุ่ม <b>แชร์ (Share)</b> <i class="fa-solid fa-arrow-up-from-bracket text-blue-500 mx-0.5"></i> บนแถบเมนูของ Safari<br>
                            2. เลื่อนลงมาเลือก <b>"เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)</b><br>
                            3. แตะ <b>"เพิ่ม" (Add)</b> มุมขวาบน
                        </p>
                    </div>
                    <div class="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                        <p class="font-bold text-gray-800 mb-1.5"><i class="fa-brands fa-chrome mr-1.5 text-emerald-600"></i> สำหรับ Chrome / Edge (Android & PC):</p>
                        <p class="text-xs text-gray-700 leading-relaxed">
                            แตะเมนูมุมขวาบน <b>(⋮)</b> แล้วเลือก <b>"ติดตั้งแอป" (Install app)</b> หรือ <b>"เพิ่มลงในหน้าจอหลัก" (Add to Home screen)</b>
                        </p>
                    </div>
                </div>
            `,
            icon: 'info',
            confirmButtonText: 'เข้าใจแล้ว',
            confirmButtonColor: '#059669'
        });
    }
};
window.pwaManager = pwaManager;
pwaManager.setupManifestAndListeners();

const queueManager = {
    key: 'pos_offline_queue',
    getQueue() { try { return JSON.parse(safeStorage.getItem(this.key)) || []; } catch(e) { return []; } },
    addToQueue(data) {
        const q = this.getQueue(); q.push(data);
        try { safeStorage.setItem(this.key, JSON.stringify(q)); this.updateIndicator(); } catch(e) {}
    },
    async sync() {
        const q = this.getQueue(); if (q.length === 0) return;
        document.getElementById('loader').classList.remove('hidden');
        let successCount = 0; const newQ = [];
        for (const item of q) {
            try {
                item.secret = MY_SECRET;
                const res = await fetch(API_URL, { method: 'POST', headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(item) });
                const json = await res.json();
                if (json.status === 'success') successCount++; else newQ.push(item);
            } catch (e) { newQ.push(item); }
        }
        safeStorage.setItem(this.key, JSON.stringify(newQ));
        this.updateIndicator();
        document.getElementById('loader').classList.add('hidden');
        if (successCount > 0) Swal.fire({icon: 'success', title: `ซิงค์สำเร็จ ${successCount} รายการ`});
    },
    updateIndicator() {
        const count = this.getQueue().length;
        const el = document.getElementById('offline-indicator');
        if (count > 0) { el.classList.remove('hidden'); document.getElementById('offline-count').innerText = count; }
        else { el.classList.add('hidden'); }
    }
};
window.queueManager = queueManager;

const api = {
    async post(payload, background = false) {
        if (!background) document.getElementById('loader').classList.remove('hidden');
        payload.secret = MY_SECRET;
        try {
            const res = await fetch(API_URL, { method: 'POST', headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
            const data = await res.json();
            if (!background) document.getElementById('loader').classList.add('hidden');
            if (data.status === 'error') throw new Error(data.message);
            return data;
        } catch (e) {
            if (!background) document.getElementById('loader').classList.add('hidden');
            const isNetworkError = (e instanceof TypeError) || !navigator.onLine;
            if (isNetworkError && (payload.action === 'save_transaction' || payload.action === 'upload_pdf')) {
                queueManager.addToQueue(payload);
                return { status: 'success', offline: true };
            } else { throw e; }
        }
    }
};
window.api = api;

const promptPayHelper = {
    crc16(data) {
        let crc = 0xFFFF;
        for (let i = 0; i < data.length; i++) {
            crc ^= data.charCodeAt(i) << 8;
            for (let j = 0; j < 8; j++) { if ((crc & 0x8000) !== 0) crc = (crc << 1) ^ 0x1021; else crc <<= 1; }
        }
        return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
    },
    generate(id, amount) {
        let target = id.replace(/[^0-9]/g, '');
        if (target.length >= 15) target = "0315" + target; 
        else if (target.length === 13) target = "0213" + target; 
        else if (target.length === 10) target = "01130066" + target.substring(1); 
        else target = "02" + target.length.toString().padStart(2, '0') + target;

        const merchantInfo = "0016A000000677010111" + target;
        const tag29 = "29" + String(merchantInfo.length).padStart(2, '0') + merchantInfo;
        let payload = "000201010212" + tag29 + "5802TH5303764";
        if (amount) { let amtStr = parseFloat(amount).toFixed(2); payload += "54" + amtStr.length.toString().padStart(2, '0') + amtStr; }
        payload += "6304"; return payload + this.crc16(payload);
    }
};
window.promptPayHelper = promptPayHelper;

const configManager = {
    getPrintConfig() {
        const printerType = safeStorage.getItem('pos_printer_type') || '107mm';
        const rawThreshold = parseInt(safeStorage.getItem('pos_inline_threshold'), 10);
        const rawMinWeight = parseFloat(safeStorage.getItem('pos_min_weight_warning'));
        const rawThermalAttach = safeStorage.getItem('pos_thermal_attachment');
        return {
            printerType,
            inlineThreshold: Number.isFinite(rawThreshold) && rawThreshold > 0 ? rawThreshold : 20,
            minWeightWarning: Number.isFinite(rawMinWeight) && rawMinWeight >= 0 ? rawMinWeight : 20,
            printThermalAttachment: rawThermalAttach === null ? true : rawThermalAttach === '1'
        };
    },
    init() {
        const cfg = this.getPrintConfig();
        const select = document.getElementById('printer-type-setting');
        if (select) select.value = cfg.printerType;
        const thEl = document.getElementById('inline-threshold-setting');
        if (thEl) thEl.value = cfg.inlineThreshold;
        const minWEl = document.getElementById('min-weight-warning-setting');
        if (minWEl) minWEl.value = cfg.minWeightWarning;
        const taEl = document.getElementById('thermal-attachment-setting');
        if (taEl) taEl.checked = cfg.printThermalAttachment;
    },
    save() {
        const select = document.getElementById('printer-type-setting');
        if (select) safeStorage.setItem('pos_printer_type', select.value);
        const thEl = document.getElementById('inline-threshold-setting');
        if (thEl) {
            const v = parseInt(thEl.value, 10);
            safeStorage.setItem('pos_inline_threshold', String(Number.isFinite(v) && v > 0 ? v : 20));
        }
        const minWEl = document.getElementById('min-weight-warning-setting');
        if (minWEl) {
            const v = parseFloat(minWEl.value);
            safeStorage.setItem('pos_min_weight_warning', String(Number.isFinite(v) && v >= 0 ? v : 20));
        }
        const taEl = document.getElementById('thermal-attachment-setting');
        if (taEl) safeStorage.setItem('pos_thermal_attachment', taEl.checked ? '1' : '0');
        ui.closeModal('settings-modal');
        Swal.fire({ icon: 'success', title: 'บันทึกการตั้งค่าสำเร็จ', timer: 1500, showConfirmButton: false });
    }
};
window.configManager = configManager;

const ui = {
    openModal(id) { 
        const el = document.getElementById(id);
        if(el) el.classList.remove('hidden'); 
        if(id==='product-modal' && typeof app !== 'undefined') app.renderProdList(); 
        if(id==='bank-modal' && typeof app !== 'undefined') app.renderBankList(); 
        if(id==='settings-modal' && typeof configManager !== 'undefined') configManager.init(); 
    },
    closeModal(id) { 
        const el = document.getElementById(id);
        if(el) el.classList.add('hidden'); 
    }
};
window.ui = ui;

const lineShare = {
    _lastImageBase64: null,
    _images: [],
    _currentPage: 0,
    _debtText: null,

    setReadyImage(base64) {
        this._lastImageBase64 = base64;
        this._images = base64 ? [base64] : [];
        this._currentPage = 0;
    },
    setReadyImages(images) {
        this._images = Array.isArray(images) ? images.filter(Boolean) : [];
        this._lastImageBase64 = this._images[0] || null;
        this._currentPage = 0;
    },
    setDebtText(text) { this._debtText = text; },

    _updatePreview() {
        const previewImg = document.getElementById('line-image-preview');
        const loadingText = document.getElementById('line-loading-text');
        const nav = document.getElementById('line-page-nav');
        const indicator = document.getElementById('line-page-indicator');
        const current = this._images[this._currentPage] || this._lastImageBase64;
        if (previewImg && current) {
            previewImg.src = current;
            previewImg.classList.remove('hidden');
        }
        if (loadingText) loadingText.classList.add('hidden');
        if (nav && indicator) {
            if (this._images.length > 1) {
                nav.classList.remove('hidden');
                indicator.innerText = `หน้า ${this._currentPage + 1}/${this._images.length}`;
            } else {
                nav.classList.add('hidden');
            }
        }
    },

    prevPage() {
        if (this._images.length <= 1) return;
        this._currentPage = (this._currentPage - 1 + this._images.length) % this._images.length;
        this._updatePreview();
    },

    nextPage() {
        if (this._images.length <= 1) return;
        this._currentPage = (this._currentPage + 1) % this._images.length;
        this._updatePreview();
    },

    openModal() {
        if (!this._lastImageBase64 && this._images.length === 0) {
            return Swal.fire('กำลังประมวลผล', 'กรุณารอสักครู่ให้ระบบสร้างรูปภาพใบเสร็จ...', 'info');
        }
        ui.openModal('line-share-modal');
        this._updatePreview();
        
        const btnShare = document.getElementById('btn-share-api');
        if (navigator.canShare && navigator.canShare({ files: [new File([], '')] })) {
            btnShare.classList.remove('hidden');
        } else {
            btnShare.classList.add('hidden');
        }
    },

    async shareViaAPI() {
        const list = this._images.length > 0 ? this._images : (this._lastImageBase64 ? [this._lastImageBase64] : []);
        if (list.length === 0) return;
        try {
            const files = [];
            for (let i = 0; i < list.length; i++) {
                const res = await fetch(list[i]);
                const blob = await res.blob();
                files.push(new File([blob], `receipt_p${i + 1}.jpg`, { type: 'image/jpeg' }));
            }
            await navigator.share({ files, title: 'ใบเสร็จรับเงิน', text: 'ขอบคุณที่ใช้บริการ ผลไม้ By เจ๊เนาว์' });
        } catch(e) {}
    },

    downloadImage() {
        const list = this._images.length > 0 ? this._images : (this._lastImageBase64 ? [this._lastImageBase64] : []);
        if (list.length === 0) return;
        const ts = Date.now();
        list.forEach((src, i) => {
            const a = document.createElement('a');
            a.href = src;
            a.download = list.length > 1 ? `Receipt_${ts}_p${i + 1}.jpg` : `Receipt_${ts}.jpg`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
        });
    },

    async shareDebtLINE() {
        if (!this._debtText) return;
        window.open(`https://line.me/R/msg/text/?${encodeURIComponent(this._debtText)}`, '_blank');
    },

    async copyDebtText() {
        if (!this._debtText) return;
        try {
            await navigator.clipboard.writeText(this._debtText);
            Swal.fire({icon: 'success', title: 'คัดลอกข้อความแล้ว', text: 'นำไปวางใน LINE ได้เลย', timer: 1500, showConfirmButton: false});
        } catch (e) {
            const textArea = document.createElement("textarea");
            textArea.value = this._debtText;
            document.body.appendChild(textArea);
            textArea.select();
            try {
                document.execCommand('copy');
                Swal.fire({icon: 'success', title: 'คัดลอกข้อความแล้ว', text: 'นำไปวางใน LINE ได้เลย', timer: 1500, showConfirmButton: false});
            } catch (err) {
                Swal.fire('ผิดพลาด', 'ไม่สามารถคัดลอกได้', 'error');
            }
            document.body.removeChild(textArea);
        }
    }
};
window.lineShare = lineShare;

let initProducts = [{ id: 1, name: 'ทุเรียนหมอนทอง', baskets: Array(50).fill(1), threshold: 10 }];
try { const p = JSON.parse(safeStorage.getItem('pos_products')); if(Array.isArray(p)) initProducts = p; } catch(e){}
let initBanks = [];
try { const b = JSON.parse(safeStorage.getItem('pos_banks')); if(Array.isArray(b)) initBanks = b; } catch(e){}
let initCustomers = [];
try { const c = JSON.parse(safeStorage.getItem('pos_customers')); if(Array.isArray(c)) initCustomers = c; } catch(e){}

const app = {
    data: {
        cart: [], products: initProducts, banks: initBanks, customers: initCustomers, payMethod: 'เงินสด', selectedBank: null, invNo: '', reviseRefInvoice: null, currentDebtList: [], debtPayMethod: 'เงินสด', debtSelectedBank: null,
        reportData: [], reportVisibility: { month: false, week: false, today: false, filter: false }, calculatedTotals: { month: 0, week: 0, today: 0, filter: 0 }, currentFilteredReport: [], currentDebtMap: {}         
    },

    init() {
        this.data.products.forEach(p => {
            if (p.grades) {
                p.price = p.grades[0] ? p.grades[0].price : 0;
                p.baskets = p.grades[0] ? p.grades[0].baskets || [] : [];
                delete p.grades;
            }
        });
        safeStorage.setItem('pos_products', JSON.stringify(this.data.products));

        this.resetForm(); this.renderProdList(); this.loadProducts(); this.loadBanks(); this.updateCustomerDatalist(); this.loadCustomerNames(); this.updateTime(); setInterval(() => this.updateTime(), 1000);
        if(typeof queueManager !== 'undefined') queueManager.updateIndicator();
        
        const localDate = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0];
        const printDateEl = document.getElementById('print-specific-date'); if(printDateEl) printDateEl.value = localDate;
    },

    updateCustomerDatalist(extraNames = []) {
        const nameSet = new Set();
        (this.data.customers || []).forEach(n => { if (n && String(n).trim()) nameSet.add(String(n).trim()); });
        (this.data.reportData || []).forEach(d => { if (d && d.customerName && String(d.customerName).trim()) nameSet.add(String(d.customerName).trim()); });
        (extraNames || []).forEach(n => { if (n && String(n).trim()) nameSet.add(String(n).trim()); });

        const sortedNames = Array.from(nameSet).sort((a, b) => a.localeCompare(b, 'th'));
        this.data.customers = sortedNames;
        safeStorage.setItem('pos_customers', JSON.stringify(sortedNames));

        const escapeAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const optionsHtml = sortedNames.map(c => `<option value="${escapeAttr(c)}">`).join('');

        ['customer-list', 'dash-customer-list'].forEach(id => {
            const dl = document.getElementById(id);
            if (dl) dl.innerHTML = optionsHtml;
        });
    },

    normalizeDateStr(raw) {
        if (!raw) return '';
        const s = String(raw).trim();
        // YYYY-MM-DD (or ISO timestamp)
        let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (m) {
            let y = parseInt(m[1], 10);
            const mo = parseInt(m[2], 10);
            const d = parseInt(m[3], 10);
            if (y > 2400) y -= 543;
            return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
        // DD/MM/YYYY or D/M/YYYY
        m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (m) {
            const d = parseInt(m[1], 10);
            const mo = parseInt(m[2], 10);
            let y = parseInt(m[3], 10);
            if (y > 2400) y -= 543;
            return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
        const parsed = new Date(s);
        if (!isNaN(parsed.getTime())) {
            const y = parsed.getFullYear();
            const mo = parsed.getMonth() + 1;
            const d = parsed.getDate();
            return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
        return s;
    },

    formatThaiDate(dateStr) {
        const norm = this.normalizeDateStr(dateStr);
        const m = norm.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return dateStr || '-';
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const d = parseInt(m[3], 10);
        if (mo < 1 || mo > 12 || d < 1 || d > 31) return dateStr || '-';
        return `${d}/${mo}/${y + 543}`;
    },

    async loadCustomerNames() {
        try {
            const res = await api.post({ action: 'get_report' }, true);
            if (res.status === 'success' && Array.isArray(res.data)) {
                this.data.reportData = res.data.map(r => ({ ...r, date: this.normalizeDateStr(r.date) }));
                this.updateCustomerDatalist();
            }
        } catch(e) {}
    },

    updateTime() {
        const el = document.getElementById('current-datetime');
        if (!el) return;
        const now = new Date();
        el.textContent = `${now.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' })} ${now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`;
    },

    genInv() {
        const localDate = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000));
        const d = localDate.toISOString().slice(2,10).replace(/-/g,'');
        let usedNums = [];
        try { usedNums = JSON.parse(safeStorage.getItem('pos_used_inv_nums') || '[]'); } catch(e) {}
        let rand = Math.floor(Math.random() * 90000) + 10000;
        usedNums.push(rand);
        safeStorage.setItem('pos_used_inv_nums', JSON.stringify(usedNums));
        this.data.invNo = `INV-${d}-${rand}`;
        const invNoEl = document.getElementById('inv-no');
        if (invNoEl) invNoEl.value = this.data.invNo;
    },

    printHtmlPopup(printWindow, contentHtml) {
        if(printWindow) {
            printWindow.document.open();
            printWindow.document.write(`<html><head><title>พิมพ์เอกสาร</title><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;500;600;700&display=swap" rel="stylesheet"><style>body { margin: 0; padding: 0; font-family: 'Prompt', sans-serif; color: #000; } .print-page, .print-attachment-page { display: block; margin: 0 auto; page-break-inside: avoid; break-inside: avoid; } @media print { body { margin: 0; -webkit-print-color-adjust: exact; } @page { margin: 0; } .print-attachment-page { page-break-before: always !important; break-before: page !important; } }</style></head><body><div style="display: block; width: 100%;">${contentHtml}</div><script>setTimeout(() => { window.print(); window.close(); }, 800);<\/script></body></html>`);
            printWindow.document.close();
        }
    },

    async loadProducts() {
        try {
            const res = await api.post({ action: 'get_products' }, true);
            if (res.status === 'success' && Array.isArray(res.data) && res.data.length > 0) {
                this.data.products = res.data;
                safeStorage.setItem('pos_products', JSON.stringify(res.data));
                this.renderProdList();
                this.renderCart();
            }
        } catch(e) {}
    },

    async forceLoadProducts(btnEl) {
        try {
            const res = await api.post({ action: 'get_products' }, true);
            if (res.status === 'success' && Array.isArray(res.data)) {
                this.data.products = res.data;
                safeStorage.setItem('pos_products', JSON.stringify(res.data));
                this.renderProdList();
                this.renderCart();
                Swal.fire({ icon: 'success', title: 'อัปเดตสินค้าจากชีตสำเร็จ', timer: 1500, showConfirmButton: false });
            }
        } catch(e) {
            Swal.fire('ผิดพลาด', 'ไม่สามารถดึงข้อมูลสินค้าจากชีตได้', 'error');
        }
    },

    async loadBanks() {
        const cachedBanks = safeStorage.getItem('pos_banks');
        if (cachedBanks && JSON.parse(cachedBanks).length > 0) { this.data.banks = JSON.parse(cachedBanks); this.renderBankList(); return; }
        try { const res = await api.post({ action: 'get_banks' }, true); if (res.status === 'success' && res.data.length > 0) { this.data.banks = res.data; safeStorage.setItem('pos_banks', JSON.stringify(res.data)); this.renderBankList(); } } catch(e) {}
    },

    async forceLoadBanks(btnEl) {
        try { const res = await api.post({ action: 'get_banks' }, true); if (res.status === 'success') { this.data.banks = res.data; safeStorage.setItem('pos_banks', JSON.stringify(res.data)); this.renderBankList(); Swal.fire({icon: 'success', title: 'อัปเดตบัญชีสำเร็จ', timer: 1500, showConfirmButton: false}); } } catch(e) {}
    },

    clearDebtForm() {
        document.getElementById('debt-pay-name').value = ''; document.getElementById('debt-pay-amt').value = ''; document.getElementById('modal-debt-val').innerText = '0.00';
        document.getElementById('debt-display-area').classList.add('hidden'); document.getElementById('debt-breakdown').innerHTML = ''; document.getElementById('debt-breakdown').classList.add('hidden');
        this.setDebtPayment('เงินสด');
    },

    resetForm() {
        this.data.cart = []; this.data.payMethod = 'เงินสด'; this.data.selectedBank = null; this.data.reviseRefInvoice = null; this.genInv();
        const banner = document.getElementById('revise-banner'); if (banner) banner.classList.add('hidden');
        const localDate = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0]; document.getElementById('inv-date').value = localDate;
        document.getElementById('cust-name').value = ''; document.getElementById('inp-discount').value = ''; this.clearDebtForm();
        const bulkSelect = document.getElementById('bulk-deposit-select'); if(bulkSelect) bulkSelect.value = '';
        this.addRow(); this.setPayment('เงินสด', document.querySelector('.payment-option:first-child'));
    },

    cancelRevise() {
        this.data.reviseRefInvoice = null;
        const banner = document.getElementById('revise-banner');
        if (banner) banner.classList.add('hidden');
        this.resetForm();
    },

    startReviseInvoice(invoiceId) {
        const bill = (this.data.reportData || []).find(d => String(d.invoiceId) === String(invoiceId) && d.note !== 'ชำระหนี้ค้าง');
        if (!bill) return Swal.fire('ไม่พบข้อมูลบิล', 'ไม่สามารถดึงข้อมูลบิลที่ต้องการแก้ไขได้', 'warning');

        this.data.reviseRefInvoice = {
            invoiceId: bill.invoiceId,
            totalAmount: Number(bill.totalAmount) || 0,
            paymentMethod: bill.paymentMethod || '',
            date: bill.date || '',
            customerName: bill.customerName || ''
        };

        document.getElementById('cust-name').value = bill.customerName || '';
        if (bill.date) document.getElementById('inv-date').value = bill.date;
        document.getElementById('inp-discount').value = '';

        const banner = document.getElementById('revise-banner');
        const refLabel = document.getElementById('revise-ref-label');
        if (refLabel) refLabel.innerText = `${bill.invoiceId} (ยอดเดิม ${(Number(bill.totalAmount)||0).toLocaleString('th-TH')} ฿)`;
        if (banner) banner.classList.remove('hidden');

        // Parse items back into cart rows including basket weights
        const newCart = [];
        const regex = /(?:^|,\s*)([^,\[\(]+?)(?:\s*\[([^\]]*)\])?\s*\(([\d.]+)\s*x\s*([\d.]+)\)/g;
        let match;
        let idx = 0;
        while ((match = regex.exec(bill.items || '')) !== null) {
            const name = match[1].trim();
            const weightsRaw = match[2] ? match[2].trim() : '';
            const totalQty = parseFloat(match[3]) || 0;
            const price = parseFloat(match[4]) || 0;
            const prod = (this.data.products || []).find(p => p.name === name);
            const baskets = weightsRaw
                ? weightsRaw.split(',').map(s => parseFloat(s.trim())).filter(n => !isNaN(n))
                : (totalQty > 0 ? [totalQty] : []);
            newCart.push({
                id: Date.now() + (idx++),
                prodId: prod ? prod.id : '',
                name,
                price,
                qty: totalQty,
                deposit: 0,
                baskets,
                basketInputStr: weightsRaw || (totalQty ? String(totalQty) : ''),
                over100Confirmed: totalQty > 100
            });
        }

        this.data.cart = newCart.length > 0 ? newCart : [{ id: Date.now(), prodId: '', price: 0, qty: '', deposit: 0, name: '', baskets: [], basketInputStr: '', over100Confirmed: false }];
        this.renderCart();
        ui.closeModal('report-modal');
        Swal.fire({ icon: 'info', title: 'ดึงข้อมูลบิลเดิมแล้ว', text: `กำลังแก้ไขบิล ${bill.invoiceId} (จะไม่บวกยอดค้างเดิมซ้ำ)`, timer: 1800, showConfirmButton: false });
    },

    cancelDebtModal() {
        ui.closeModal('debt-modal');
        this.clearDebtForm();
    },

    parseBaskets(inputStr) {
        if (!inputStr) return { qty: 0, baskets: [] };
        const str = String(inputStr);
        const parts = str.split(',').map(s => s.trim()).filter(Boolean);
        const baskets = [];
        for (const part of parts) {
            if (part.includes('*')) {
                const segments = part.split('*').map(Number);
                if (segments.length === 2 && !isNaN(segments[0]) && !isNaN(segments[1])) {
                    let weight, count;
                    if (Number.isInteger(segments[1]) && segments[1] > 1) {
                        weight = segments[0]; count = segments[1];
                    } else if (Number.isInteger(segments[0]) && segments[0] > 1) {
                        weight = segments[1]; count = segments[0];
                    } else {
                        weight = segments[0]; count = Math.round(segments[1]);
                    }
                    for (let i = 0; i < count; i++) { baskets.push(weight); }
                }
            } else {
                const weight = parseFloat(part);
                if (!isNaN(weight)) { baskets.push(weight); }
            }
        }
        const totalQty = Math.round(baskets.reduce((sum, w) => sum + w, 0) * 100) / 100;
        return { qty: totalQty, baskets: baskets };
    },

    formatWeightGrid(weights, isThermal = false, options = {}) {
        if (!weights || weights.length === 0) return '';
        const cfg = (typeof configManager !== 'undefined' && configManager.getPrintConfig)
            ? configManager.getPrintConfig()
            : { minWeightWarning: 20, printerType: isThermal ? '107mm' : 'a5' };
        if (typeof PrintPaginator !== 'undefined') {
            const grid = PrintPaginator.computeGrid(options.printerType || (isThermal ? '107mm' : 'a5'));
            return PrintPaginator.renderWeightGridHtml(weights, grid.colsPerRow, {
                isThermal,
                fontSize: isThermal ? '19.5px' : '12pt',
                headerFontSize: isThermal ? '14px' : '9pt',
                minWeightWarning: options.minWeightWarning !== undefined ? options.minWeightWarning : cfg.minWeightWarning,
                showHeader: options.showHeader !== false
            });
        }
        return '';
    },

    async uploadPdf(invId, base64) {
        try {
            await api.post({ 
                action: 'upload_pdf', 
                fileName: `Receipt_${invId}.pdf`, 
                fileData: base64, 
                mimeType: 'application/pdf' 
            }, true);
        } catch(e) {
            console.warn("Upload PDF Error:", e);
        }
    },

    addRow() {
        let newItem = {id:Date.now(), prodId:'', price:0, qty:'', deposit:0, name:'', baskets:[], basketInputStr:''};
        if (this.data.cart.length > 0) {
            const lastItem = this.data.cart[this.data.cart.length - 1];
            if (lastItem.prodId) { newItem.prodId = lastItem.prodId; newItem.name = lastItem.name; newItem.price = lastItem.price; newItem.deposit = lastItem.deposit; }
        }
        this.data.cart.push(newItem);
        this.renderCart();
    },

    updateRow(id, key, val) {
        const item = this.data.cart.find(x => x.id === id);
        if (!item) return;
        if (key === 'prodId') {
            const p = this.data.products.find(x => String(x.id) === String(val));
            if (p && p.grades) { p.price = p.grades[0] ? p.grades[0].price : 0; p.baskets = p.grades[0] ? p.grades[0].baskets || [] : []; delete p.grades; }
            item.prodId = val; item.name = p ? p.name : ''; item.price = p ? p.price : 0; item.qty = ''; item.baskets = []; item.basketInputStr = '';
        } else if (key === 'qty') {
            item.over100Confirmed = false;
            const parsed = this.parseBaskets(String(val));
            if (parsed.baskets.length > 0) {
                item.qty = parsed.qty;
                item.baskets = parsed.baskets;
                item.basketInputStr = val;
            } else {
                const v = parseFloat(val);
                item.qty = isNaN(v) ? '' : v;
                item.baskets = isNaN(v) ? [] : [v];
                item.basketInputStr = val;
            }
        } else if (key === 'price' || key === 'deposit') {
            item[key] = val === '' ? '' : parseFloat(val);
        }
        this.renderCart();
    },

    handleQtyEnter(e, id, el) {
        if (e.key === 'Enter') {
            e.preventDefault();
            this.updateRow(id, 'qty', el.value);
            this.addRow();
            
            setTimeout(() => {
                const tbody = document.getElementById('cart-body');
                if (tbody) {
                    const inputs = tbody.querySelectorAll('input[type="text"]');
                    if (inputs.length > 0) inputs[inputs.length - 1].focus();
                }
            }, 50);
        }
    },

    delRow(id) { this.data.cart = this.data.cart.filter(x => x.id !== id); if (this.data.cart.length === 0) this.addRow(); else this.renderCart(); },
    setAllDeposit(val) { if (val === "") return; const v = parseFloat(val); this.data.cart.forEach(item => item.deposit = v); this.renderCart(); document.getElementById('bulk-deposit-select').value = ""; },

    sanitizeWeightInput(el) {
        if (!el) return;
        const raw = el.value || '';
        // Allow digits, dot (max 1 per token), minus only at start of token, comma and asterisk for multi-basket notation
        const tokens = raw.split(',');
        const cleanedTokens = tokens.map(tok => {
            const leadingSpace = tok.match(/^\s*/)[0];
            const parts = tok.trimStart().split('*');
            const cleanParts = parts.map(part => {
                let out = '';
                let hasDot = false;
                for (let i = 0; i < part.length; i++) {
                    const ch = part[i];
                    if (ch >= '0' && ch <= '9') {
                        out += ch;
                    } else if (ch === '.' && !hasDot) {
                        out += ch;
                        hasDot = true;
                    } else if (ch === '-' && out.length === 0) {
                        out += ch;
                    }
                }
                return out;
            });
            return leadingSpace + cleanParts.join('*');
        });
        const cleaned = cleanedTokens.join(',');
        if (cleaned !== raw) el.value = cleaned;
    },

    validateCartRow(item) {
        const errors = [];
        let warnOver100 = false;
        const str = String(item.basketInputStr !== undefined && item.basketInputStr !== '' ? item.basketInputStr : (item.qty === '' ? '' : item.qty)).trim();
        if (str !== '') {
            const tokens = str.split(',').map(s => s.trim()).filter(Boolean);
            for (const tok of tokens) {
                const segs = tok.split('*').map(s => s.trim()).filter(Boolean);
                for (const seg of segs) {
                    const num = Number(seg);
                    if (Number.isFinite(num) && num < 0) {
                        if (!errors.includes('น้ำหนักติดลบ (< 0) กรุณาแก้ไข')) errors.push('น้ำหนักติดลบ (< 0) กรุณาแก้ไข');
                    }
                    const dotIdx = seg.indexOf('.');
                    if (dotIdx !== -1 && seg.slice(dotIdx + 1).length > 1) {
                        if (!errors.includes('ทศนิยมเกิน 1 ตำแหน่ง กรุณาแก้ไข')) errors.push('ทศนิยมเกิน 1 ตำแหน่ง กรุณาแก้ไข');
                    }
                }
            }
        }
        const totalQty = item.qty === '' ? 0 : (parseFloat(item.qty) || 0);
        if (totalQty < 0 && !errors.includes('น้ำหนักติดลบ (< 0) กรุณาแก้ไข')) {
            errors.push('น้ำหนักติดลบ (< 0) กรุณาแก้ไข');
        }
        if (errors.length === 0 && totalQty > 100 && !item.over100Confirmed) {
            warnOver100 = true;
        }
        return { errors, warnOver100, totalQty };
    },

    confirmOver100(id) {
        const item = this.data.cart.find(x => x.id === id);
        if (!item) return;
        item.over100Confirmed = true;
        this.renderCart();
    },

    syncValidationButtons(hasBlockingError) {
        const btnAdd = document.getElementById('btn-add-row');
        const btnCheckout = document.getElementById('btn-checkout');
        if (btnAdd) btnAdd.disabled = hasBlockingError;
        if (btnCheckout) btnCheckout.disabled = hasBlockingError;
    },

    renderCart() {
        const tbody = document.getElementById('cart-body');
        tbody.innerHTML = '';
        let sub = 0, depTotal = 0;
        let hasBlockingError = false;
        
        this.data.cart.forEach(item => {
            const q = item.qty === '' ? 0 : parseFloat(item.qty) || 0;
            const p = item.price === '' ? 0 : parseFloat(item.price) || 0;
            const d = parseFloat(item.deposit) || 0;
            const hasWeight = q > 0;
            const effectiveDeposit = hasWeight ? d : 0;
            const lineTotal = (p * q) + effectiveDeposit;
            sub += (p * q); depTotal += effectiveDeposit;

            const v = this.validateCartRow(item);
            if (v.errors.length > 0) hasBlockingError = true;
            
            const opts = `<option value="">--เลือกสินค้า--</option>` + this.data.products.map(prod => {
                if (prod.grades) { prod.price = prod.grades[0] ? prod.grades[0].price : 0; prod.baskets = prod.grades[0] ? prod.grades[0].baskets || [] : []; delete prod.grades; }
                return `<option value="${prod.id}" ${String(prod.id) === String(item.prodId) ? 'selected' : ''}>${prod.name}</option>`;
            }).join('');
            
            const depOpts = [0, 100, 200].map(v => `<option value="${v}" ${v == item.deposit ? 'selected' : ''}>${v === 0 ? 'ไม่มัดจำ' : v}</option>`).join('');
            const depInactiveClass = (!hasWeight && d > 0) ? 'opacity-50' : '';
            const depTitle = (!hasWeight && d > 0) ? 'title="ยังไม่คิดค่ามัดจำ จนกว่าจะกรอกน้ำหนักสินค้า"' : '';
            const inputErrClass = v.errors.length > 0 ? 'border-red-500 bg-red-50 text-red-700' : (v.warnOver100 ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-gray-200 text-emerald-600');
            const displayVal = (item.basketInputStr !== undefined && item.basketInputStr !== '') ? item.basketInputStr : item.qty;

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="p-1"><select class="custom-input w-full p-2.5 border border-gray-200 rounded-lg bg-white text-sm font-semibold" onchange="app.updateRow(${item.id},'prodId',this.value)">${opts}</select></td>
                <td class="p-1"><input type="number" class="custom-input w-full p-2.5 border border-gray-200 rounded-lg text-right text-sm" placeholder="0" value="${item.price}" onfocus="this.select()" onchange="app.updateRow(${item.id},'price',this.value)"></td>
                <td class="p-1"><input type="text" inputmode="decimal" class="custom-input w-full p-2.5 border rounded-lg text-center text-sm font-bold ${inputErrClass}" placeholder="0.00" value="${displayVal}" onfocus="this.select()" oninput="app.sanitizeWeightInput(this)" onchange="app.updateRow(${item.id},'qty',this.value)" onkeydown="app.handleQtyEnter(event, ${item.id}, this)"></td>
                <td class="p-1"><select class="custom-input w-full p-2.5 border border-gray-200 rounded-lg text-center bg-white text-sm text-gray-500 ${depInactiveClass}" ${depTitle} onchange="app.updateRow(${item.id},'deposit',this.value)">${depOpts}</select></td>
                <td class="p-1 text-right font-bold text-gray-700 text-sm py-2">${lineTotal.toLocaleString('th-TH')}</td>
                <td class="p-1 text-center text-red-400 hover:text-red-600 cursor-pointer" onclick="app.delRow(${item.id})"><i class="fa-solid fa-trash-can"></i></td>
            `;
            tbody.appendChild(tr);

            if (v.errors.length > 0) {
                const errTr = document.createElement('tr');
                errTr.innerHTML = `<td colspan="6" class="px-2 pb-1"><div class="bg-red-50 border border-red-300 text-red-700 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-2"><i class="fa-solid fa-circle-exclamation"></i> ${v.errors.join(' | ')}</div></td>`;
                tbody.appendChild(errTr);
            } else if (v.warnOver100) {
                const warnTr = document.createElement('tr');
                warnTr.innerHTML = `<td colspan="6" class="px-2 pb-1"><div class="bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center justify-between gap-2"><span><i class="fa-solid fa-triangle-exclamation text-amber-500 mr-1"></i> น้ำหนักรวม ${v.totalQty.toLocaleString('th-TH')} กก. (เกิน 100 กก.) กรุณาตรวจสอบและยืนยัน</span><button type="button" onclick="app.confirmOver100(${item.id})" class="bg-amber-500 hover:bg-amber-600 text-white px-2.5 py-1 rounded-md text-[11px] font-bold shrink-0">ยืนยันว่าถูกต้อง</button></div></td>`;
                tbody.appendChild(warnTr);
            }
        });
        
        this.syncValidationButtons(hasBlockingError);
        const disc = parseFloat(document.getElementById('inp-discount').value) || 0;
        const total = sub + depTotal - disc;
        document.getElementById('sum-subtotal').innerText = sub.toLocaleString('th-TH',{minimumFractionDigits:2});
        document.getElementById('sum-deposit').innerText = depTotal.toLocaleString('th-TH',{minimumFractionDigits:2});
        document.getElementById('sum-total').innerText = total.toLocaleString('th-TH',{minimumFractionDigits:2});
    },

    expandedProdId: null,

    renderProdList() {
        document.getElementById('prod-list').innerHTML = this.data.products.map(p => {
            if (p.grades) { p.price = p.grades[0] ? p.grades[0].price : 0; p.baskets = p.grades[0] ? p.grades[0].baskets || [] : []; delete p.grades; }
            const baskets = p.baskets || []; const count = baskets.length;
            const isExpanded = this.expandedProdId === p.id;
            let expandedHtml = isExpanded ? `<tr class="bg-gray-50"><td colspan="4" class="p-3 border-t"><div class="space-y-3"><div class="flex gap-2"><input id="add-baskets-input-${p.id}" type="number" min="1" class="custom-input flex-1 p-1.5 border rounded-lg text-sm text-center" placeholder="เติมจำนวนตะกร้า"><button class="bg-blue-600 text-white px-3 py-1 rounded-lg text-xs font-bold" onclick="app.addBasketsToProduct(${p.id}, event)"><i class="fa-solid fa-plus"></i> เติม</button></div></div></td></tr>` : '';

            return `<tr class="cursor-pointer hover:bg-gray-50 transition-colors" onclick="app.toggleProdExpand(${p.id})">
                <td class="p-3 font-medium text-slate-800"><div class="flex items-center gap-1.5"><i class="fa-solid ${isExpanded ? 'fa-angle-down' : 'fa-angle-right'} text-gray-400 text-xs w-4"></i>${p.name}</div></td>
                <td class="text-right p-3 font-semibold">${(p.price || 0).toLocaleString('th-TH')} ฿</td>
                <td class="text-right p-3"><span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-lg font-semibold text-xs">${count} ใบ</span></td>
                <td class="text-center text-red-400 hover:text-red-600 cursor-pointer p-3" onclick="event.stopPropagation(); app.delProd(${p.id})"><i class="fa-solid fa-trash-can"></i></td>
            </tr>${expandedHtml}`;
        }).join('');
    },

    toggleProdExpand(id) { this.expandedProdId = this.expandedProdId === id ? null : id; this.renderProdList(); },

    addBasketsToProduct(prodId, event) {
        if (event) event.stopPropagation();
        const input = document.getElementById(`add-baskets-input-${prodId}`);
        if (!input) return;
        const val = parseInt(input.value.trim());
        if (isNaN(val) || val <= 0) return Swal.fire('ผิดพลาด', 'กรุณาระบุจำนวน', 'warning');
        const p = this.data.products.find(x => String(x.id) === String(prodId));
        if (p) {
            if (!p.baskets) p.baskets = [];
            for (let i = 0; i < val; i++) p.baskets.push(1);
            safeStorage.setItem('pos_products', JSON.stringify(this.data.products));
            this.renderProdList(); Swal.fire({ icon: 'success', title: `เพิ่ม ${val} ใบเรียบร้อย`, timer: 1000, showConfirmButton: false });
        }
    },

    addProduct() {
        const n = document.getElementById('new-prod-name').value.trim();
        const price = parseFloat(document.getElementById('new-prod-price').value);
        const stock = parseInt(document.getElementById('new-prod-stock').value) || 0;
        if (n && !isNaN(price)) {
            this.data.products.push({ id: Date.now(), name: n, price: price, baskets: Array(stock).fill(1), threshold: 0 });
            safeStorage.setItem('pos_products', JSON.stringify(this.data.products));
            this.renderProdList(); this.renderCart();
            document.getElementById('new-prod-name').value = ''; document.getElementById('new-prod-price').value = ''; document.getElementById('new-prod-stock').value = '';
            Swal.fire({ icon: 'success', title: 'เพิ่มสินค้าเรียบร้อย', timer: 1500, showConfirmButton: false });
        }
    },

    delProd(id) {
        this.data.products = this.data.products.filter(p => String(p.id) !== String(id));
        safeStorage.setItem('pos_products', JSON.stringify(this.data.products));
        this.renderProdList(); this.renderCart();
    },

    renderBankList() {
        document.getElementById('bank-list-manage').innerHTML = this.data.banks.map(b => `<tr><td class="p-2 font-medium">${b.name}</td><td class="text-center text-red-400 cursor-pointer p-2" onclick="app.delBank(${b.id})"><i class="fa-solid fa-trash"></i></td></tr>`).join('');
        const chipsContainer = document.getElementById('bank-list-chips');
        if(this.data.banks.length === 0) chipsContainer.innerHTML = `<div class="text-xs text-slate-400 italic w-full text-center py-2">ยังไม่มีบัญชี</div>`;
        else chipsContainer.innerHTML = this.data.banks.map(b => `<div class="bank-chip px-3 py-1.5 rounded-lg text-xs font-medium ${this.data.selectedBank === b.name ? 'selected' : 'bg-white'}" onclick="app.selectBank('${b.name}', this)"><i class="fa-solid fa-building-columns mr-1"></i> ${b.name}</div>`).join('');
    },
    addBank() {
        const n = document.getElementById('new-bank-name').value.trim();
        const pp = document.getElementById('new-bank-promptpay').value.trim();
        if(n) { this.data.banks.push({id:Date.now(), name:n, promptpay: pp}); safeStorage.setItem('pos_banks', JSON.stringify(this.data.banks)); document.getElementById('new-bank-name').value = ''; document.getElementById('new-bank-promptpay').value = ''; this.renderBankList(); }
    },
    delBank(id) { this.data.banks = this.data.banks.filter(b=>b.id!==id); safeStorage.setItem('pos_banks', JSON.stringify(this.data.banks)); this.renderBankList(); },
    selectBank(name, el) { this.data.selectedBank = name; document.querySelectorAll('.bank-chip').forEach(c => c.classList.remove('selected')); el.classList.add('selected'); },

    setDebtPayment(m) {
        this.data.debtPayMethod = m; document.getElementById('debt-pay-cash').classList.toggle('active', m === 'เงินสด'); document.getElementById('debt-pay-transfer').classList.toggle('active', m === 'โอน');
        const bankArea = document.getElementById('debt-bank-area');
        if (m === 'โอน') { bankArea.classList.remove('hidden'); this.renderDebtBankList(); } else { bankArea.classList.add('hidden'); this.data.debtSelectedBank = null; }
    },
    renderDebtBankList() {
        const container = document.getElementById('debt-bank-chips');
        if (this.data.banks.length === 0) { container.innerHTML = '<div class="text-xs text-slate-400">ไม่มีข้อมูลบัญชี</div>'; return; }
        container.innerHTML = this.data.banks.map(b => `<div class="bank-chip px-3 py-1.5 rounded-lg text-xs font-medium ${this.data.debtSelectedBank === b.name ? 'selected' : 'bg-white'}" onclick="app.selectDebtBank('${b.name}', this)"><i class="fa-solid fa-building-columns mr-1"></i> ${b.name}</div>`).join('');
    },
    selectDebtBank(name, el) { this.data.debtSelectedBank = name; document.querySelectorAll('#debt-bank-chips .bank-chip').forEach(c => c.classList.remove('selected')); el.classList.add('selected'); },

    setPayment(m, el) {
        this.data.payMethod = m; document.querySelectorAll('.payment-option').forEach(x=>x.classList.remove('active')); if(el) el.classList.add('active');
        const bankArea = document.getElementById('bank-selector-area');
        if(m === 'โอน (QR Code)') { bankArea.classList.remove('hidden'); this.renderBankList(); } else { bankArea.classList.add('hidden'); this.data.selectedBank = null; }
    },

    async checkDebt() {
        const name = document.getElementById('cust-name').value.trim();
        if(!name) return Swal.fire('แจ้งเตือน', 'กรุณาระบุชื่อลูกค้า', 'warning');
        try { 
            const res = await api.post({ action: 'get_debt', name: name }); 
            if(res.status==='success') {
                if (res.debt > 0) {
                    Swal.fire({
                        title: `หนี้คงค้าง: ${res.debt.toLocaleString('th-TH')} บาท`,
                        text: `ลูกค้า: ${name}`,
                        icon: 'info',
                        showDenyButton: true,
                        showCancelButton: true,
                        confirmButtonText: '<i class="fa-solid fa-print"></i> พิมพ์',
                        denyButtonText: '<i class="fa-brands fa-line"></i> แชร์รูป',
                        cancelButtonText: 'ปิด',
                        confirmButtonColor: '#2563eb',
                        denyButtonColor: '#06C755'
                    }).then((result) => {
                        if (result.isConfirmed) {
                            app.printDebtStatement(name);
                        } else if (result.isDenied) {
                            app.shareDebtStatement(name);
                        }
                    });
                } else {
                    Swal.fire(`หนี้คงค้าง: 0.00 บาท`, `ลูกค้า: ${name}`, 'success');
                }
            } 
        } catch(e) {}
    },

    async checkDebtInModal() {
        const name = document.getElementById('debt-pay-name').value.trim();
        if(!name) return;
        document.getElementById('modal-debt-val').innerText = "..."; document.getElementById('debt-display-area').classList.remove('hidden');
        const breakdownDiv = document.getElementById('debt-breakdown'); breakdownDiv.innerHTML = ''; breakdownDiv.classList.add('hidden');
        this.data.currentDebtList = [];
        try {
            const res = await api.post({ action: 'get_report' });
            if(res.status === 'success') {
                const transactions = res.data; const custTx = transactions.filter(t => t.customerName === name); custTx.sort((a,b) => (a.date + a.time).localeCompare(b.date + b.time));
                const debtMap = {}; const debtBills = [];
                custTx.forEach(x => { if(x.note !== 'ชำระหนี้ค้าง' && (x.paymentMethod.includes('รอชำระ') || x.paymentMethod.includes('ชำระแล้ว') || x.paymentMethod.includes('ชำระครบแล้ว'))) { debtMap[x.invoiceId] = x.totalAmount; debtBills.push(x); } });

                let generalPool = 0;
                custTx.forEach(x => {
                    if(x.note === 'ชำระหนี้ค้าง') {
                        let allocatedAmount = 0; const match = x.items.match(/\[(.*?)\]/);
                        if (match) { match[1].split(',').forEach(alloc => { const [inv, amtStr] = alloc.split(':'); const amt = parseFloat(amtStr); if (inv && !isNaN(amt) && debtMap[inv] !== undefined) { debtMap[inv] = Math.round((debtMap[inv] - amt) * 100) / 100; allocatedAmount += amt; } }); }
                        generalPool += (x.totalAmount - allocatedAmount);
                    }
                });

                let totalDebt = 0; const outstandingBills = [];
                debtBills.forEach(x => {
                    let remain = debtMap[x.invoiceId];
                    if (remain > 0.01 && generalPool > 0.01) { const deduct = Math.min(remain, generalPool); remain = Math.round((remain - deduct) * 100) / 100; generalPool = Math.round((generalPool - deduct) * 100) / 100; debtMap[x.invoiceId] = remain; }
                    if (remain > 0.01) { outstandingBills.push({ ...x, remaining: remain }); totalDebt += remain; }
                });

                document.getElementById('modal-debt-val').innerText = totalDebt.toLocaleString('th-TH'); this.data.currentDebtList = outstandingBills;
                if(outstandingBills.length > 0) {
                    breakdownDiv.classList.remove('hidden');
                    let html = `<div class="flex justify-between items-center mb-2"><p class="font-bold text-slate-500 text-[10px] uppercase">เลือกบิลที่ต้องการชำระ:</p></div>`;
                    html += outstandingBills.map(b => `<label class="flex justify-between items-center border-b border-red-100 py-2 text-slate-600 text-xs cursor-pointer"><div class="flex items-center gap-2"><input type="checkbox" class="debt-checkbox w-4 h-4 text-amber-500 rounded" value="${b.invoiceId}" data-amount="${b.remaining}" onchange="app.calcSelectedDebt()"><span>${b.date} (${b.invoiceId})</span></div><span class="font-bold text-red-500">${b.remaining.toLocaleString('th-TH')}</span></label>`).join('');
                    breakdownDiv.innerHTML = html;
                }
            }
        } catch(e) { document.getElementById('modal-debt-val').innerText = "0.00"; }
    },

    calcSelectedDebt() {
        const checkboxes = document.querySelectorAll('.debt-checkbox:checked');
        let total = 0; checkboxes.forEach(cb => total += parseFloat(cb.dataset.amount));
        document.getElementById('debt-pay-amt').value = total;
    },

    async prepareDebtStatementDOM(name) {
        const res = await api.post({ action: 'get_report' });
        if (res.status !== 'success') throw new Error('ไม่สามารถดึงข้อมูลได้');

        const transactions = res.data;
        const custTx = transactions.filter(t => t.customerName === name);
        custTx.sort((a,b) => (a.date + a.time).localeCompare(b.date + b.time));

        const debtMap = {}; const debtBills = [];
        custTx.forEach(x => {
            if (x.note !== 'ชำระหนี้ค้าง' && (x.paymentMethod.includes('รอชำระ') || x.paymentMethod.includes('ชำระแล้ว') || x.paymentMethod.includes('ชำระครบแล้ว'))) {
                debtMap[x.invoiceId] = x.totalAmount;
                debtBills.push(x);
            }
        });

        let generalPool = 0;
        custTx.forEach(x => {
            if (x.note === 'ชำระหนี้ค้าง') {
                let allocatedAmount = 0; const match = x.items.match(/\[(.*?)\]/);
                if (match) {
                    match[1].split(',').forEach(alloc => {
                        const [inv, amtStr] = alloc.split(':'); const amt = parseFloat(amtStr);
                        if (inv && !isNaN(amt) && debtMap[inv] !== undefined) {
                            debtMap[inv] = Math.round((debtMap[inv] - amt) * 100) / 100;
                            allocatedAmount += amt;
                        }
                    });
                }
                generalPool += (x.totalAmount - allocatedAmount);
            }
        });

        let totalDebt = 0; const outstandingBills = [];
        debtBills.forEach(x => {
            let remain = debtMap[x.invoiceId];
            if (remain > 0.01 && generalPool > 0.01) {
                const deduct = Math.min(remain, generalPool);
                remain = Math.round((remain - deduct) * 100) / 100;
                generalPool = Math.round((generalPool - deduct) * 100) / 100;
                debtMap[x.invoiceId] = remain;
            }
            if (remain > 0.01) {
                outstandingBills.push({ ...x, remaining: remain });
                totalDebt += remain;
            }
        });

        if (outstandingBills.length === 0) {
            throw new Error(`ลูกค้า "${name}" ไม่มียอดหนี้ค้างชำระ`);
        }

        const now = new Date();
        const dateStr = now.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

        document.getElementById('di-date').innerText = dateStr;
        document.getElementById('di-name').innerText = name;
        document.getElementById('di-count').innerText = outstandingBills.length;
        document.getElementById('di-total').innerText = totalDebt.toLocaleString('th-TH') + ' ฿';

        const diBody = document.getElementById('di-body');
        diBody.innerHTML = outstandingBills.map(b => `
            <tr>
                <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: center;">${b.date}</td>
                <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: center; font-family: monospace;">${b.invoiceId}</td>
                <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: right;">${b.totalAmount.toLocaleString('th-TH')}</td>
                <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: right; font-weight: bold; color: #dc2626;">${b.remaining.toLocaleString('th-TH')}</td>
            </tr>
        `).join('');

        const elDom = document.getElementById('debt-invoice-render-area');
        if (elDom && elDom.parentElement) {
            const container = elDom.parentElement;
            container.style.left = '0px';
            container.style.top = '0px';
            container.style.zIndex = '-9999';
            container.style.opacity = '1';
            
            try {
                const canvas = await html2canvas(elDom, { scale: 2, useCORS: true, logging: false });
                const imgData = canvas.toDataURL('image/jpeg', 0.95);
                lineShare.setReadyImage(imgData);
            } finally {
                container.style.left = '-9999px';
            }
        }

        return { name, outstandingBills, totalDebt, dateStr };
    },

    async shareDebtStatement(targetName) {
        const name = targetName || document.getElementById('debt-pay-name').value.trim() || document.getElementById('cust-name').value.trim();
        if (!name) return Swal.fire('แจ้งเตือน', 'กรุณาระบุชื่อลูกค้าเพื่อสร้างรูปใบแจ้งหนี้', 'warning');

        document.getElementById('loader').classList.remove('hidden');
        try {
            await this.prepareDebtStatementDOM(name);
            document.getElementById('loader').classList.add('hidden');
            lineShare.openModal();
        } catch(e) {
            document.getElementById('loader').classList.add('hidden');
            Swal.fire('แจ้งเตือน', e.message, 'info');
        }
    },

    async printDebtStatement(targetName) {
        const name = targetName || document.getElementById('debt-pay-name').value.trim() || document.getElementById('cust-name').value.trim();
        if (!name) return Swal.fire('แจ้งเตือน', 'กรุณาระบุชื่อลูกค้าเพื่อพิมพ์ใบแจ้งหนี้', 'warning');

        const printWindow = window.open('', '_blank');
        if (!printWindow) return Swal.fire('แจ้งเตือน', 'กรุณาอนุญาต Pop-up บนเบราว์เซอร์ เพื่อพิมพ์บิล', 'warning');
        printWindow.document.write('<html><body><h2 style="text-align:center;margin-top:20%;font-family:sans-serif;">กำลังเตรียมเอกสารใบแจ้งหนี้...</h2></body></html>');

        try {
            const { outstandingBills, totalDebt, dateStr } = await this.prepareDebtStatementDOM(name);

            const rows = outstandingBills.map(b => `
                <tr>
                    <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: center;">${b.date}</td>
                    <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: center; font-family: monospace;">${b.invoiceId}</td>
                    <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: right;">${b.totalAmount.toLocaleString('th-TH')}</td>
                    <td style="padding: 6px 4px; border-bottom: 1px dotted #e5e7eb; text-align: right; font-weight: bold; color: #dc2626;">${b.remaining.toLocaleString('th-TH')}</td>
                </tr>
            `).join('');

            const printContentHtml = `
                <div style="width: 148mm; min-height: 200mm; background: white; padding: 8mm; box-sizing: border-box; font-size: 9pt; line-height: 1.4; color: #1f2937; position: relative; font-family: 'Prompt', sans-serif;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 2px solid #dc2626;">
                        <div>
                            <div style="font-size: 16pt; font-weight: bold; color: #dc2626; line-height: 1;">ใบแจ้งยอดค้างชำระ</div>
                            <div style="font-size: 10pt; font-weight: bold; color: #dc2626;">STATEMENT OF ACCOUNT</div>
                            <div style="font-size: 8.5pt; color: #555; margin-top: 5px;"><b>วันที่ออกเอกสาร:</b> ${dateStr}</div>
                        </div>
                        <div style="text-align: right;">
                            <div style="font-size: 14pt; font-weight: bold; color: #1f2937;">ผลไม้ By เจ๊เนาว์</div>
                            <div style="font-size: 8.5pt; color: #4b5563;">ตลาดเมืองใหม่ จ.เชียงใหม่<br>โทร. 081-114-7477</div>
                        </div>
                    </div>

                    <div style="margin-bottom: 10px; padding: 6px 10px; background: #fef2f2; border: 1px solid #fee2e2; border-radius: 8px; font-size: 9.5pt; font-weight: bold; color: #991b1b; display: flex; justify-content: space-between;">
                        <span>ชื่อลูกค้า / ลูกหนี้: ${name}</span>
                        <span>จำนวนบิลค้าง: ${outstandingBills.length} บิล</span>
                    </div>

                    <table style="width: 100%; font-size: 9pt; border-collapse: collapse; margin-bottom: 10px; table-layout: fixed;">
                        <thead>
                            <tr style="background-color: #f9fafb;">
                                <th style="border-bottom: 1.5px solid #374151; text-align: center; padding: 5px 2px; width: 25%;">วันที่</th>
                                <th style="border-bottom: 1.5px solid #374151; text-align: center; padding: 5px 2px; width: 35%;">เลขที่บิล</th>
                                <th style="border-bottom: 1.5px solid #374151; text-align: right; padding: 5px 2px; width: 20%;">ยอดเดิม</th>
                                <th style="border-bottom: 1.5px solid #374151; text-align: right; padding: 5px 2px; width: 20%;">คงค้าง</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>

                    <div style="display: flex; justify-content: flex-end; align-items: center; margin-top: 12px; padding-top: 8px; border-top: 2px double #374151;">
                        <div style="text-align: right;">
                            <div style="font-size: 10pt; font-weight: bold; color: #4b5563;">ยอดค้างชำระรวมทั้งสิ้น</div>
                            <div style="font-size: 20pt; font-weight: bold; color: #dc2626; border-bottom: 2px double #dc2626; padding-bottom: 2px; display: inline-block;">
                                ${totalDebt.toLocaleString('th-TH')} ฿
                            </div>
                        </div>
                    </div>

                    <div style="margin-top: 20px; text-align: center; font-size: 8pt; color: #6b7280;">
                        กรุณาตรวจสอบยอดและชำระเงิน ขอบคุณที่อุดหนุนครับ / Thank you<br>Powered by JAE-solution
                    </div>
                </div>
            `;

            this.printHtmlPopup(printWindow, printContentHtml);
        } catch (e) {
            if (printWindow) printWindow.close();
            Swal.fire('ผิดพลาด', 'ไม่สามารถสร้างใบแจ้งหนี้ได้: ' + e.message, 'error');
        }
    },

    async submitDebtPayment() {
        const name = document.getElementById('debt-pay-name').value.trim(); const amtInput = document.getElementById('debt-pay-amt').value; const amt = parseFloat(amtInput);
        if(!name || !amt || isNaN(amt)) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาระบุยอดชำระให้ถูกต้อง', 'warning');
        
        let finalPayMethod = this.data.debtPayMethod;
        if (finalPayMethod === 'โอน') { if (!this.data.debtSelectedBank) return Swal.fire('กรุณาเลือกบัญชี', 'โปรดเลือกบัญชีธนาคารรับเงิน', 'warning'); finalPayMethod = `โอน(${this.data.debtSelectedBank})`; }
        
        let remainingPayment = amt; const paidBills = [];
        const checkedBoxes = document.querySelectorAll('.debt-checkbox:checked'); const selectedIds = Array.from(checkedBoxes).map(cb => cb.value);
        const selectedBills = []; const unselectedBills = [];
        this.data.currentDebtList.forEach(bill => { if (selectedIds.includes(bill.invoiceId)) selectedBills.push(bill); else unselectedBills.push(bill); });

        for (const bill of selectedBills) {
            if (remainingPayment <= 0) break;
            const paidForThisBill = Math.min(remainingPayment, bill.remaining);
            paidBills.push({ invoiceId: bill.invoiceId, date: bill.date, paid: paidForThisBill, remainingAfterPay: bill.remaining - paidForThisBill });
            remainingPayment -= paidForThisBill;
        }
        for (const bill of unselectedBills) {
            if (remainingPayment <= 0) break;
            const paidForThisBill = Math.min(remainingPayment, bill.remaining);
            paidBills.push({ invoiceId: bill.invoiceId, date: bill.date, paid: paidForThisBill, remainingAfterPay: bill.remaining - paidForThisBill });
            remainingPayment -= paidForThisBill;
        }

        const now = new Date(); const localDate = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().slice(0,10);
        let allocationStrs = paidBills.map(b => `${b.invoiceId}:${b.paid}`); const itemsStr = `ชำระหนี้ค้าง [${allocationStrs.join(',')}]`;
        const payId = 'PAY-' + Date.now();
        const payload = { action: 'save_transaction', invoiceId: payId, date: localDate, time: now.toLocaleTimeString('th-TH'), customerName: name, items: itemsStr, totalAmount: amt, paymentMethod: finalPayMethod, note: 'ชำระหนี้ค้าง' };
        
        const res = await api.post(payload);
        if(res.status==='success') {
            this.updateCustomerDatalist([name]);
            ui.closeModal('debt-modal');
            
            let debtSummaryText = `✅ ยืนยันการรับชำระยอดค้าง\n━━━━━━━━━━━━━━\nอ้างอิง: ${payId}\n📅 วันที่: ${new Date().toLocaleDateString('th-TH', {day:'numeric', month:'long', year:'numeric'})}\n👤 ลูกค้า: ${name}\n━━━━━━━━━━━━━━\nนำไปหักยอดบิลดังนี้:\n`;
            
            paidBills.forEach(b => {
                const statusStr = b.remainingAfterPay <= 0.01 ? ' [🟢 ปิดยอด]' : ` (เหลือ ${b.remainingAfterPay.toLocaleString('th-TH')})`;
                debtSummaryText += ` • บิล: ${b.invoiceId}\n   ตัดยอด: ${b.paid.toLocaleString('th-TH')}${statusStr}\n`;
            });
            
            debtSummaryText += `━━━━━━━━━━━━━━\n💰 ยอดรับชำระรวม: ${amt.toLocaleString('th-TH')} ฿\n💳 ชำระผ่าน: ${finalPayMethod}\n━━━━━━━━━━━━━━\nขอบคุณครับ 🙏`;
            lineShare.setDebtText(debtSummaryText);

            const elDom = document.getElementById('receipt-render-area');
            if (elDom && elDom.parentElement) {
                elDom.parentElement.style.left = '0px';
                try {
                    const canvas = await html2canvas(elDom, { scale: 2, useCORS: true });
                    const imgData = canvas.toDataURL('image/jpeg', 0.95);
                    lineShare.setReadyImage(imgData);

                    const JS_PDF = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : window.jsPDF;
                    if (JS_PDF) {
                        const pdf = new JS_PDF({ orientation: 'p', unit: 'mm', format: 'a5' });
                        const pdfW = pdf.internal.pageSize.getWidth(); 
                        const pdfH = (canvas.height * pdfW) / canvas.width;
                        pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH); 
                        const pdfBase64 = pdf.output('datauristring').split(',')[1];
                        await this.uploadPdf(payId, pdfBase64);
                    }
                } catch(e) { console.warn('Debt PDF Error', e); }
                elDom.parentElement.style.left = '-9999px';
            }

            Swal.fire({ 
                icon:'success', 
                title: 'บันทึกการชำระหนี้สำเร็จ', 
                html: `
                    <div class="mt-4 space-y-3">
                        <p class="text-sm text-gray-500">คุณสามารถส่งข้อความสรุปยอดชำระไปยัง LINE ได้ทันที</p>
                        <button onclick="lineShare.shareDebtLINE()" class="w-full bg-[#06C755] text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg hover:bg-[#05b54c]">
                            <i class="fa-brands fa-line text-lg"></i> ส่งข้อความเข้า LINE
                        </button>
                        <button onclick="lineShare.copyDebtText()" class="w-full bg-gray-100 text-gray-700 py-3 rounded-xl font-bold flex items-center justify-center gap-2">
                            <i class="fa-solid fa-copy"></i> คัดลอกข้อความ
                        </button>
                    </div>
                `, 
                showConfirmButton: true,
                confirmButtonText: 'ปิด',
                confirmButtonColor: '#6b7280'
            });
            this.resetForm();
        }
    },

    async processCheckout() {
        const name = document.getElementById('cust-name').value.trim(); 
        const total = parseFloat(document.getElementById('sum-total').innerText.replace(/,/g,''));
        
        const validationStates = this.data.cart.map(item => this.validateCartRow(item));
        if (validationStates.some(v => v.errors.length > 0)) {
            return Swal.fire('ข้อมูลน้ำหนักไม่ถูกต้อง', 'กรุณาแก้ไขรายการที่มีแถบเตือนสีแดงก่อนบันทึกบิล', 'error');
        }
        if (validationStates.some(v => v.warnOver100)) {
            return Swal.fire('กรุณายืนยันน้ำหนัก', 'มีรายการที่น้ำหนักรวมเกิน 100 กก. กรุณากดปุ่ม "ยืนยันว่าถูกต้อง" ในแถบสีเหลืองก่อนบันทึก', 'warning');
        }

        const validCart = this.data.cart.filter(x => x.name && parseFloat(x.qty) > 0);
        
        if(!name || (validCart.length === 0 && total <= 0)) return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาระบุชื่อลูกค้า และ รายการสินค้า', 'warning');
        
        let finalPayMethod = this.data.payMethod;
        if (finalPayMethod === 'โอน (QR Code)') { 
            if (!this.data.selectedBank) return Swal.fire('กรุณาเลือกบัญชี', 'โปรดเลือกบัญชีรับเงิน', 'warning'); 
            finalPayMethod = `โอน(${this.data.selectedBank})`; 
        }
        
        const printWindow = window.open('', '_blank');
        if(!printWindow) return Swal.fire('แจ้งเตือน', 'กรุณาอนุญาต Pop-up บนเบราว์เซอร์ เพื่อพิมพ์บิล', 'warning');
        printWindow.document.write('<html><body><h2 style="text-align:center;margin-top:20%;font-family:sans-serif;">กำลังเตรียมเอกสาร...</h2></body></html>');

        const reviseRef = this.data.reviseRefInvoice;
        let oldDebt = null;
        try { const r = await api.post({ action: 'get_debt', name: name }); if(r.status==='success') oldDebt = r.debt; } catch(e){}
        if (reviseRef && oldDebt !== null && (reviseRef.paymentMethod || '').includes('รอชำระ')) {
            // Never double-count the original bill's total in oldDebt when revising it
            oldDebt = Math.max(0, Math.round((oldDebt - (Number(reviseRef.totalAmount) || 0)) * 100) / 100);
        }
        
        const groupedForStr = {};
        validCart.forEach(i => {
            const key = `${i.name}|${i.price}`;
            if (!groupedForStr[key]) groupedForStr[key] = { name: i.name, price: Number(i.price||0), weights: [], totalQty: 0 };
            if (i.baskets && i.baskets.length > 0) groupedForStr[key].weights.push(...i.baskets);
            else if (Number(i.qty) > 0) groupedForStr[key].weights.push(Number(i.qty));
            groupedForStr[key].totalQty = Math.round((groupedForStr[key].totalQty + Number(i.qty||0)) * 100) / 100;
        });
        const itemsStr = Object.values(groupedForStr).map(g => {
            const wStr = g.weights.length > 0 ? ` [${g.weights.join(',')}]` : '';
            return `${g.name}${wStr} (${g.totalQty}x${g.price})`;
        }).join(', ');
        
        const payload = {
            action: 'save_transaction',
            date: document.getElementById('inv-date').value,
            time: new Date().toLocaleTimeString('th-TH'),
            invoiceId: this.data.invNo,
            customerName: name,
            items: itemsStr,
            totalAmount: total,
            paymentMethod: finalPayMethod,
            note: reviseRef ? `แก้ไขบิล ${reviseRef.invoiceId}` : 'ขายสินค้า',
            ...(reviseRef ? { refInvoiceNo: reviseRef.invoiceId } : {})
        };

        if (reviseRef) {
            this.data.reportData = (this.data.reportData || []).filter(d => String(d.invoiceId) !== String(reviseRef.invoiceId));
        }

        validCart.forEach(item => {
            if (!item.prodId) return;
            const p = this.data.products.find(p => String(p.id) === String(item.prodId));
            if (p && p.baskets) {
                const deductCount = (item.baskets && item.baskets.length > 0) ? item.baskets.length : (parseFloat(item.qty) > 0 ? 1 : 0);
                for (let i = 0; i < deductCount; i++) { if (p.baskets.length > 0) p.baskets.pop(); }
            }
        });
        safeStorage.setItem('pos_products', JSON.stringify(this.data.products));
        this.renderProdList();

        api.post(payload, true).catch(e => {});
        this.updateCustomerDatalist([name]);
        lineShare._lastImageBase64 = null;

        this.printA5({...payload, paymentMethod: finalPayMethod}, oldDebt, printWindow, validCart);
        this.resetForm();
        document.getElementById('line-share-btn').classList.remove('hidden');

        Swal.fire({ 
            icon:'success', 
            title: 'บันทึกเรียบร้อย', 
            html: `
                <div class="mt-4 mb-2 space-y-3">
                    <p class="text-sm text-gray-500">คุณสามารถส่งรูปภาพใบเสร็จให้ลูกค้าทาง LINE ได้</p>
                    <button onclick="lineShare.openModal();" class="w-full bg-[#06C755] text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg hover:bg-[#05b54c]">
                        <i class="fa-solid fa-image text-lg"></i> แชร์รูปใบเสร็จ
                    </button>
                </div>
            `, 
            showConfirmButton: true,
            confirmButtonText: 'ปิดหน้าต่าง',
            confirmButtonColor: '#6b7280'
        });
    },

    printA5(data, oldDebt, printWindow, cartItems) {
        const [py, pm, pd] = data.date.split('-'); const formattedDate = new Date(py, pm - 1, pd).toLocaleDateString('th-TH');
        const subtotal = document.getElementById('sum-subtotal').innerText; const deposit = document.getElementById('sum-deposit').innerText; const discount = document.getElementById('inp-discount').value || '0.00'; const total = data.totalAmount.toLocaleString('th-TH');
        
        document.getElementById('r-inv').innerText = data.invoiceId; document.getElementById('r-date').innerText = formattedDate; document.getElementById('r-time').innerText = data.time; document.getElementById('r-name').innerText = data.customerName; document.getElementById('r-pay').innerText = data.paymentMethod;

        let qrCanvas = null; const qrSection = document.getElementById('r-qr-section');
        if (data.paymentMethod.includes('โอน')) {
            qrSection.classList.remove('hidden'); let targetPromptPay = SHOP_PROMPTPAY_ID; let bankName = "";
            const bankMatch = data.paymentMethod.match(/โอน\((.*)\)/);
            if (bankMatch && bankMatch[1]) bankName = bankMatch[1].trim();
            if (bankName) { const selectedBankObj = this.data.banks.find(b => b.name === bankName); if (selectedBankObj && selectedBankObj.promptpay) targetPromptPay = selectedBankObj.promptpay; }
            const qrEl = document.getElementById('promptpay-qr');
            new QRious({ element: qrEl, value: promptPayHelper.generate(targetPromptPay, data.totalAmount), size: 105, level: 'M' });
            qrCanvas = qrEl.toDataURL('image/png');
        } else { qrSection.classList.add('hidden'); }

        const items = (cartItems && cartItems.length > 0) ? cartItems : this.data.cart; const rBody = document.getElementById('r-body');
        const groupedItems = {};
        items.filter(i => i.name).forEach(i => {
            const key = `${i.name}|${i.price}`;
            if (!groupedItems[key]) groupedItems[key] = { name: i.name, price: Number(i.price||0), weights: [], totalQty: 0, lineTotal: 0 };
            if (i.baskets && i.baskets.length > 0) {
                groupedItems[key].weights.push(...i.baskets);
            } else if (Number(i.qty) > 0) {
                groupedItems[key].weights.push(Number(i.qty));
            }
            groupedItems[key].totalQty = Math.round((groupedItems[key].totalQty + Number(i.qty||0)) * 100) / 100;
            groupedItems[key].lineTotal += (Number(i.qty||0) * Number(i.price||0));
        });

        const printCfg = configManager.getPrintConfig();
        const printerType = printCfg.printerType;
        const isThermalPrinter = printerType === '107mm' || printerType === '80mm';
        const allWeights = [];
        Object.values(groupedItems).forEach(g => {
            if (Array.isArray(g.weights)) allWeights.push(...g.weights);
        });

        const paginationPlan = (typeof PrintPaginator !== 'undefined')
            ? PrintPaginator.paginateWeights(allWeights, printCfg)
            : { mode: 'inline', totalBaskets: allWeights.length, totalPages: 1, pages: [], summaryNote: '', profile: { widthMm: 100, isThermal: isThermalPrinter } };
        const isAttachmentMode = paginationPlan.mode === 'attachment';
        const attachmentHtml = (isAttachmentMode && typeof PrintPaginator !== 'undefined')
            ? PrintPaginator.renderAttachmentPagesHtml(paginationPlan, {
                invoiceId: data.invoiceId,
                date: `${formattedDate} ${data.time}`,
                customerName: data.customerName
            }, printCfg)
            : '';

        rBody.innerHTML = Object.values(groupedItems).map(g => {
            const weightGrid = (!isAttachmentMode && g.weights && g.weights.length > 0)
                ? this.formatWeightGrid(g.weights, false, { printerType, minWeightWarning: printCfg.minWeightWarning })
                : (isAttachmentMode && g.weights && g.weights.length > 0
                    ? `<div style="font-size:8.5pt; color:#047857; font-weight:600;">(${g.weights.length} ใบ — ดูรายละเอียดหน้าแนบ)</div>`
                    : '');
            return `<tr><td style="vertical-align:top; padding: 4px 2px; word-break: break-word;"><div style="font-weight:700; color:#000; font-size:10pt;">${g.name}</div>${weightGrid}</td><td style="text-align:right; vertical-align:top; padding: 4px 2px; font-size:10.5pt; font-weight:700; color:#111827;">${g.price.toLocaleString('th-TH')}</td><td style="text-align:center; vertical-align:top; padding: 4px 2px; font-size:10.5pt; font-weight:700; color:#111827;">${g.totalQty.toLocaleString('th-TH')}</td><td style="text-align:right; vertical-align:top; padding: 4px 2px; font-size:10.5pt; font-weight:700; color:#000;">${g.lineTotal.toLocaleString('th-TH')}</td></tr>`;
        }).join('');

        document.getElementById('r-sub').innerText = subtotal; document.getElementById('r-dep').innerText = deposit; document.getElementById('r-disc').innerText = discount; document.getElementById('r-total').innerText = total;
 
        const hasDebt = data.paymentMethod.includes('รอชำระ') || (oldDebt !== null && oldDebt > 0);
        let oldDebtText = "", newDebtText = ""; const debtSection = document.getElementById('r-debt-section');
        if (hasDebt) {
            debtSection.classList.remove('hidden');
            oldDebtText = oldDebt !== null ? oldDebt.toLocaleString('th-TH') : "(ออฟไลน์)";
            let newDebt = oldDebt !== null ? oldDebt : 0;
            if (data.paymentMethod.includes('รอชำระ')) newDebt += data.totalAmount;
            newDebtText = oldDebt !== null ? newDebt.toLocaleString('th-TH') : "(รออัปเดต)";
            document.getElementById('r-debt-old').innerText = oldDebtText;
            document.getElementById('r-debt-new').innerText = newDebtText;
        } else { debtSection.classList.add('hidden'); }
 
        let printContentHtml = '';
        if (isThermalPrinter) {
            const thermalWidthMm = printerType === '80mm' ? 72 : 100;
            const thermalItems = Object.values(groupedItems).map(g => {
                const weightGrid = (!isAttachmentMode && g.weights && g.weights.length > 0)
                    ? this.formatWeightGrid(g.weights, true, { printerType, minWeightWarning: printCfg.minWeightWarning })
                    : (isAttachmentMode && g.weights && g.weights.length > 0
                        ? `<div style="font-size:13px; color:#000; font-weight:600;">(${g.weights.length} ใบ — ดูใบแนบ)</div>`
                        : '');
                return `
                    <tr>
                        <td style="padding: 6px 0; border-bottom: 1px dotted #555; vertical-align: top;">
                            <div style="font-size: 19px; font-weight: 700; color: #000;">${g.name}</div>
                            ${weightGrid}
                            <div style="font-size: 18px; font-weight: 700; color: #000; margin-top: 2px;">${g.totalQty.toLocaleString('th-TH')} x ${g.price.toLocaleString('th-TH')}</div>
                        </td>
                        <td style="padding: 6px 0; border-bottom: 1px dotted #555; text-align: right; font-size: 21px; font-weight: 700; color: #000; vertical-align: top;">
                            ${g.lineTotal.toLocaleString('th-TH')}
                        </td>
                    </tr>
                `;
            }).join('');

            const summaryNoteHtml = isAttachmentMode
                ? `<div style="margin: 8px 0; padding: 6px 8px; border: 1.5px solid #000; font-size: 13px; font-weight: 700; text-align: center;">${paginationPlan.summaryNote} (หน้า 1/${paginationPlan.totalPages})</div>`
                : '';

            printContentHtml = `
                <div style="width: ${thermalWidthMm}mm; margin: 0 auto; padding: 4mm; box-sizing: border-box; color: #000; font-family: 'Prompt', sans-serif;">
                    <div style="text-align: center; font-size: 26px; font-weight: bold; margin-bottom: 3px;">ใบเสร็จรับเงิน</div>
                    <div style="text-align: center; font-size: 20px; font-weight: bold; margin-bottom: 5px;">ผลไม้ By เจ๊เนาว์</div>
                    <div style="text-align: center; font-size: 14px; margin-bottom: 10px; color: #333;">ตลาดเมืองใหม่ จ.เชียงใหม่ | โทร. 081-114-7477</div>
                    
                    <div style="border-top: 2px dashed #000; border-bottom: 2px dashed #000; padding: 8px 0; margin-bottom: 12px; font-size: 16px; line-height: 1.5;">
                        <div style="display: flex; justify-content: space-between;"><span><b>เลขที่บิล:</b></span> <span>${data.invoiceId}</span></div>
                        <div style="display: flex; justify-content: space-between;"><span><b>วันที่:</b></span> <span>${formattedDate} ${data.time}</span></div>
                        <div style="display: flex; justify-content: space-between;"><span><b>ลูกค้า:</b></span> <span style="font-weight: bold;">${data.customerName}</span></div>
                        <div style="display: flex; justify-content: space-between;"><span><b>ชำระโดย:</b></span> <span>${data.paymentMethod}</span></div>
                        ${isAttachmentMode ? `<div style="display: flex; justify-content: space-between;"><span><b>หน้า:</b></span> <span>1/${paginationPlan.totalPages}</span></div>` : ''}
                    </div>

                    ${summaryNoteHtml}

                    <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; table-layout: fixed;">
                        <thead>
                            <tr>
                                <th style="text-align: left; border-bottom: 2px solid #000; padding-bottom: 5px; font-size: 16px; width: 68%;">รายการ (กก.)</th>
                                <th style="text-align: right; border-bottom: 2px solid #000; padding-bottom: 5px; font-size: 16px; width: 32%;">รวม (฿)</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${thermalItems}
                        </tbody>
                    </table>

                    <table style="width: 100%; font-size: 18px; margin-bottom: 12px; line-height: 1.5; color: #000;">
                        <tr><td style="font-weight: 600;">รวมเงินสินค้า:</td><td style="text-align: right; font-weight: 700; font-size: 20px; color: #000;">${subtotal}</td></tr>
                        <tr><td style="color: #1d4ed8; font-weight: 600;">บวก ค่ามัดจำ:</td><td style="text-align: right; font-weight: 700; font-size: 20px; color: #1d4ed8;">+${deposit}</td></tr>
                        <tr><td style="color: #b91c1c; font-weight: 600;">ลบ ส่วนหักลด:</td><td style="text-align: right; font-weight: 700; font-size: 20px; color: #b91c1c;">-${discount}</td></tr>
                    </table>

                    <div style="border-top: 3px double #000; border-bottom: 3px double #000; padding: 10px 0; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-size: 24px; font-weight: 700; color: #000;">ยอดสุทธิ</span>
                        <span style="font-size: 32px; font-weight: 700; color: #047857;">${total} ฿</span>
                    </div>

                    ${hasDebt ? `
                        <div style="border: 2px solid #000; padding: 8px 10px; margin-bottom: 12px; border-radius: 6px; font-size: 15px; color: #000;">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 3px;"><span>ยอดค้างเก่ายกมา:</span> <span style="font-weight: 700;">${oldDebtText}</span></div>
                            <div style="display: flex; justify-content: space-between; font-weight: 700; color: #b91c1c; font-size: 16px;"><span>ยอดค้างคงเหลือสุทธิ:</span> <span>${newDebtText}</span></div>
                        </div>
                    ` : ''}

                    ${qrCanvas ? `
                        <div style="text-align: center; margin-top: 12px; margin-bottom: 12px;">
                            <div style="font-size: 14px; font-weight: bold; color: #059669; margin-bottom: 4px;">สแกนเพื่อชำระเงิน</div>
                            <img src="${qrCanvas}" style="width: 140px; height: 140px; margin: 0 auto; display: block;">
                        </div>
                    ` : ''}

                    <div style="text-align: center; margin-top: 15px; font-size: 16px; font-weight: bold;">*** ขอบคุณที่อุดหนุนครับ ***</div>
                    <div style="text-align: center; margin-top: 4px; font-size: 11px; color: #555;">Powered by JAE-solution</div>
                </div>
                ${attachmentHtml}
            `;
        } else {
            const pageWidthMm = printerType === 'a4' ? 210 : 148;
            const elDom = document.getElementById('receipt-render-area');
            const styles = `<style>body { font-family: 'Prompt', sans-serif; margin: 0; } .rec-header-row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 5px; padding-bottom: 5px; border-bottom: 2px solid #059669; } .rec-header-left { text-align: left; width: 50%; } .rec-title-th { font-size: 16pt; font-weight: bold; color: #059669; line-height: 1; } .rec-title-en { font-size: 10pt; font-weight: bold; color: #059669; margin-top: -2px; } .rec-meta { font-size: 8.5pt; color: #555; margin-top: 5px; line-height: 1.4; } .rec-header-right { text-align: right; width: 50%; } .rec-shop-name { font-size: 14pt; font-weight: bold; color: #1f2937; margin-bottom: 2px; } .rec-shop-info { font-size: 8.5pt; color: #4b5563; line-height: 1.4; } .rec-customer-row { margin-bottom: 8px; padding-bottom: 4px; border-bottom: 1px dashed #e5e7eb; font-size: 9pt; display: flex; justify-content: space-between; font-weight: 500; } .rec-items-table { width: 100%; font-size: 9.5pt; border-collapse: collapse; margin-bottom: 8px; table-layout: fixed; } .rec-items-table th { border-bottom: 1.5px solid #111827; text-align: left; padding: 4px 2px; font-weight: 700; color: #111827; box-sizing: border-box; } .rec-items-table td { padding: 4px 2px; border-bottom: 1px dotted #9ca3af; vertical-align: top; box-sizing: border-box; word-break: break-word; } .rec-total-box { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 8px; padding-top: 4px; box-sizing: border-box; } .rec-total-table { width: 55%; font-size: 10.5pt; font-weight: 600; color: #111827; border-collapse: collapse; margin-left: auto; } .rec-total-table td { text-align: right; padding: 2px 0; } .rec-net-price { font-size: 17pt; font-weight: 800; color: #047857; border-top: 1.5px solid #111827; border-bottom: 2.5px solid #111827; padding: 4px 0; margin-top: 4px; text-align: right; } .rec-debt-box { text-align: left; margin-top: 8px; padding: 6px 0; border-top: 1px dashed #ccc; border-bottom: 1px dashed #ccc; font-size: 9pt; width: 100%; box-sizing: border-box; } .rec-debt-row { display: flex; justify-content: space-between; align-items: center; width: 50mm; margin-bottom: 2px; } .rec-debt-label { color: #111827; font-weight: 600; } .rec-debt-val { font-weight: 700; text-align: right; } .rec-footer-msg { margin-top: 15px; text-align: center; font-size: 8pt; color: #6b7280; } .hidden { display: none !important; }</style>`;
            const domClone = elDom.cloneNode(true);
            if (qrCanvas) {
                const cloneCanvas = domClone.querySelector('#promptpay-qr');
                if (cloneCanvas) {
                    const img = document.createElement('img');
                    img.src = qrCanvas;
                    img.style.cssText = 'margin: 0 auto; display: block; width: 105px; height: 105px;';
                    cloneCanvas.parentNode.replaceChild(img, cloneCanvas);
                }
            }
            const noteBlock = isAttachmentMode
                ? `<div style="margin: 8px 0; padding: 6px 10px; border: 1.5px solid #059669; background: #ecfdf5; color: #065f46; border-radius: 6px; font-size: 9.5pt; font-weight: 700; text-align: center;">${paginationPlan.summaryNote} — หน้า 1/${paginationPlan.totalPages}</div>`
                : '';
            printContentHtml = styles + `<div style="width: ${pageWidthMm}mm; margin: 0 auto; padding: 8mm; box-sizing: border-box; background: white; color: #1f2937; font-size: 9pt;">${domClone.innerHTML}${noteBlock}</div>${attachmentHtml}`;
        }

        this.printHtmlPopup(printWindow, printContentHtml);

        setTimeout(async () => {
            const el = document.getElementById('receipt-render-area'); 
            if (el && el.parentElement) {
                const container = el.parentElement;
                container.style.left = '0px';
                container.style.top = '0px';
                container.style.zIndex = '-9999';
                container.style.opacity = '1';
                
                try { 
                    const pageImages = [];
                    const canvas1 = await html2canvas(el, { scale: 2, useCORS: true, logging: false }); 
                    pageImages.push({ imgData: canvas1.toDataURL('image/jpeg', 0.95), w: canvas1.width, h: canvas1.height });

                    if (isAttachmentMode && attachmentHtml) {
                        const tempHost = document.createElement('div');
                        tempHost.style.cssText = 'position:fixed; left:0px; top:0px; z-index:-9999; opacity:1; background:#fff;';
                        tempHost.innerHTML = attachmentHtml;
                        document.body.appendChild(tempHost);
                        try {
                            const attachNodes = tempHost.querySelectorAll('.print-attachment-page');
                            for (let i = 0; i < attachNodes.length; i++) {
                                const c = await html2canvas(attachNodes[i], { scale: 2, useCORS: true, logging: false });
                                pageImages.push({ imgData: c.toDataURL('image/jpeg', 0.95), w: c.width, h: c.height });
                            }
                        } finally {
                            document.body.removeChild(tempHost);
                        }
                    }

                    lineShare.setReadyImages(pageImages.map(p => p.imgData));

                    const JS_PDF = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : window.jsPDF;
                    if (JS_PDF) {
                        const pdfFormat = printerType === 'a4' ? 'a4' : 'a5';
                        const pdf = new JS_PDF({ orientation: 'p', unit: 'mm', format: pdfFormat });
                        const pdfW = pdf.internal.pageSize.getWidth();
                        pageImages.forEach((p, idx) => {
                            if (idx > 0) pdf.addPage();
                            const pdfH = (p.h * pdfW) / p.w;
                            pdf.addImage(p.imgData, 'JPEG', 0, 0, pdfW, pdfH);
                        });
                        const pdfBase64 = pdf.output('datauristring').split(',')[1];
                        await this.uploadPdf(data.invoiceId, pdfBase64); 
                    }
                } catch(e) { console.warn("Upload PDF Failed", e); }
                container.style.left = '-9999px';
                container.style.zIndex = '';
            }
        }, 300);
    },

    toggleCard(type) {
        this.data.reportVisibility[type] = !this.data.reportVisibility[type];
        const isVisible = this.data.reportVisibility[type];
        document.getElementById(`icon-${type}`).className = isVisible ? 'fa-solid fa-eye text-gray-700' : 'fa-solid fa-eye-slash';
        document.getElementById(type === 'filter' ? 'rpt-filter-total' : `rpt-${type}`).innerText = isVisible ? this.data.calculatedTotals[type].toLocaleString('th-TH') : '******';
    },

    async loadReport() {
        this.data.reportVisibility = { month: false, week: false, today: false, filter: false };
        ['month', 'week', 'today', 'filter'].forEach(type => {
            const icon = document.getElementById(`icon-${type}`); const valEl = document.getElementById(type === 'filter' ? 'rpt-filter-total' : `rpt-${type}`);
            if(icon) icon.className = 'fa-solid fa-eye-slash'; if(valEl) valEl.innerText = '******';
        });

        try {
            const res = await api.post({ action: 'get_report' });
            if(res.status==='success') {
                this.data.reportData = res.data.map(r => ({ ...r, date: this.normalizeDateStr(r.date) }));
                this.updateCustomerDatalist();
                const select = document.getElementById('rpt-bank-filter');
                const staticOpts = '<option value="">-- ทั้งหมด --</option><option value="เงินสด">เงินสด</option><option value="รอชำระ">รอชำระ</option>';
                const historyBanks = new Set();
                this.data.reportData.forEach(d => { const match = d.paymentMethod.match(/โอน\((.*?)\)/); if(match && match[1]) historyBanks.add(match[1]); });
                this.data.banks.forEach(b => historyBanks.add(b.name));
                select.innerHTML = staticOpts + Array.from(historyBanks).sort().map(name => `<option value="${name}">โอน (${name})</option>`).join('');
                this.renderReportTable();
            }
        } catch(e) {}
    },

    switchReportTab(tab) {
        const salesTab = document.getElementById('tab-sales-report');
        const stockTab = document.getElementById('tab-stock-report');
        const salesContent = document.getElementById('sales-report-content');
        const stockContent = document.getElementById('stock-report-content');
        
        if (tab === 'sales') {
            salesTab.className = "px-5 py-2.5 text-sm font-bold border-b-2 border-purple-600 text-purple-700 flex items-center gap-2";
            stockTab.className = "px-5 py-2.5 text-sm font-bold border-b-2 border-transparent text-gray-500 hover:text-purple-600 flex items-center gap-2 transition-all";
            salesContent.classList.remove('hidden');
            stockContent.classList.add('hidden');
            document.getElementById('report-title-text').innerText = "รายงานยอดขาย";
        } else {
            salesTab.className = "px-5 py-2.5 text-sm font-bold border-b-2 border-transparent text-gray-500 hover:text-purple-600 flex items-center gap-2 transition-all";
            stockTab.className = "px-5 py-2.5 text-sm font-bold border-b-2 border-purple-600 text-purple-700 flex items-center gap-2";
            salesContent.classList.add('hidden');
            stockContent.classList.remove('hidden');
            document.getElementById('report-title-text').innerText = "รายงานสต็อกคงเหลือ";
            this.renderStockReport();
        }
    },

    renderStockReport() {
        const container = document.getElementById('stock-report-list');
        if (!container) return;
        
        if (this.data.products.length === 0) {
            container.innerHTML = `<div class="text-center py-10 text-gray-400 italic">ไม่มีข้อมูลสินค้าในระบบ</div>`;
            return;
        }

        container.innerHTML = this.data.products.map(p => {
            const count = (p.baskets || []).length;
            return `<div class="bg-white p-6 rounded-3xl border shadow-sm flex justify-between items-center"><div><h4 class="font-extrabold text-slate-800 text-lg">${p.name}</h4><p class="text-xs text-gray-400">ราคา: ${(p.price||0).toLocaleString('th-TH')} ฿</p></div><div class="text-right"><span class="text-xl font-bold text-emerald-600">${count} ใบ</span></div></div>`;
        }).join('');
    },

    clearReportFilters() { ['rpt-search','rpt-bank-filter','rpt-start-date','rpt-end-date'].forEach(id => document.getElementById(id).value = ''); this.renderReportTable(); },

    renderReportTable() {
        const search = document.getElementById('rpt-search').value.toLowerCase();
        const bankFilter = document.getElementById('rpt-bank-filter').value;
        const startDate = document.getElementById('rpt-start-date').value;
        const endDate = document.getElementById('rpt-end-date').value;
        
        let filtered = this.data.reportData.filter(d => {
            const matchText = (d.customerName||'').toLowerCase().includes(search) || (d.invoiceId||'').toLowerCase().includes(search);
            let matchDate = true;
            if(startDate && d.date < startDate) matchDate = false;
            if(endDate && d.date > endDate) matchDate = false;
            let matchBank = true;
            if(bankFilter) {
                if(bankFilter === 'เงินสด') { if(!d.paymentMethod.includes('เงินสด')) matchBank = false; }
                else if(bankFilter === 'รอชำระ') { if(!(d.paymentMethod.includes('รอชำระ') || d.paymentMethod.includes('ชำระแล้ว') || d.paymentMethod.includes('ชำระครบแล้ว'))) matchBank = false; }
                else { if(!d.paymentMethod.includes(`โอน(${bankFilter})`)) matchBank = false; }
            }
            return matchText && matchDate && matchBank;
        });
        
        const now = new Date(); const localNow = new Date(now.getTime() - (now.getTimezoneOffset() * 60000));
        const todayStr = localNow.toISOString().slice(0, 10); const currentMonthPrefix = todayStr.substring(0, 7); 
        const dayOfWeek = localNow.getUTCDay(); const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        const monday = new Date(localNow); monday.setUTCDate(localNow.getUTCDate() - diffToMon); const startOfWeekStr = monday.toISOString().slice(0, 10);
        const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6); const endOfWeekStr = sunday.toISOString().slice(0, 10);

        const debtMap = {}; const custGroups = {};
        this.data.reportData.forEach(x => { if(!custGroups[x.customerName]) custGroups[x.customerName] = []; custGroups[x.customerName].push(x); });
        
        Object.values(custGroups).forEach(group => {
            group.sort((a,b) => (a.date + a.time).localeCompare(b.date + b.time));
            let generalPool = 0;
            group.forEach(x => { if(x.note !== 'ชำระหนี้ค้าง' && (x.paymentMethod.includes('รอชำระ') || x.paymentMethod.includes('ชำระแล้ว') || x.paymentMethod.includes('ชำระครบแล้ว'))) { debtMap[x.invoiceId] = x.totalAmount; } });
            group.forEach(x => {
                if(x.note === 'ชำระหนี้ค้าง') {
                    let allocatedAmount = 0; const match = x.items.match(/\[(.*?)\]/);
                    if (match) {
                        match[1].split(',').forEach(alloc => {
                            const [inv, amtStr] = alloc.split(':'); const amt = parseFloat(amtStr);
                            if (inv && !isNaN(amt) && inv !== 'OVERPAYMENT' && debtMap[inv] !== undefined) { debtMap[inv] = Math.round((debtMap[inv] - amt) * 100) / 100; allocatedAmount += amt; }
                        });
                    }
                    generalPool += (x.totalAmount - allocatedAmount); generalPool = Math.round(generalPool * 100) / 100;
                }
            });
            group.forEach(x => {
                if(x.note !== 'ชำระหนี้ค้าง' && (x.paymentMethod.includes('รอชำระ') || x.paymentMethod.includes('ชำระแล้ว') || x.paymentMethod.includes('ชำระครบแล้ว'))) {
                    let remain = debtMap[x.invoiceId];
                    if (remain > 0.01 && generalPool > 0.01) { const deduct = Math.min(remain, generalPool); remain = Math.round((remain - deduct) * 100) / 100; generalPool = Math.round((generalPool - deduct) * 100) / 100; debtMap[x.invoiceId] = remain; }
                }
            });
        });

        if (bankFilter === 'รอชำระ') { filtered = filtered.filter(d => { if (d.note === 'ชำระหนี้ค้าง') return false; const remain = debtMap[d.invoiceId]; return remain !== undefined && remain > 0.01; }); }

        this.data.currentFilteredReport = filtered; this.data.currentDebtMap = debtMap;

        let sumMonth=0, sumWeek=0, sumToday=0;
        this.data.reportData.forEach(d => {
            if(d.note === 'ชำระหนี้ค้าง') return;
            if(d.date.startsWith(currentMonthPrefix)) sumMonth += d.totalAmount;
            if(d.date >= startOfWeekStr && d.date <= endOfWeekStr) sumWeek += d.totalAmount;
            if(d.date === todayStr) sumToday += d.totalAmount;
        });

        let sumFilteredTotal = 0;
        filtered.forEach(d => { 
            if(d.note !== 'ชำระหนี้ค้าง') { 
                if(bankFilter === 'รอชำระ') { const remain = debtMap[d.invoiceId]; sumFilteredTotal += (remain !== undefined ? remain : d.totalAmount); } 
                else { sumFilteredTotal += d.totalAmount; } 
            } 
        });
        
        this.data.calculatedTotals = { month: sumMonth, week: sumWeek, today: sumToday, filter: sumFilteredTotal };
        const v = this.data.reportVisibility;
        
        document.getElementById('rpt-month').innerText = v.month ? sumMonth.toLocaleString('th-TH') : '******';
        document.getElementById('rpt-week').innerText = v.week ? sumWeek.toLocaleString('th-TH') : '******';
        document.getElementById('rpt-today').innerText = v.today ? sumToday.toLocaleString('th-TH') : '******';
        document.getElementById('rpt-filter-total').innerText = v.filter ? sumFilteredTotal.toLocaleString('th-TH') : '******';
        
        const container = document.getElementById('rpt-container'); container.innerHTML = '';
        const grouped = filtered.reduce((acc, curr) => {
            const normDate = this.normalizeDateStr(curr.date);
            const date = this.formatThaiDate(normDate);
            if (!acc[normDate]) acc[normDate] = { date, sortKey: normDate, total: 0, pending: 0, items: [] };
            if (curr.note !== 'ชำระหนี้ค้าง') { 
                acc[normDate].total += curr.totalAmount; 
                if(curr.paymentMethod.includes('รอชำระ') || curr.paymentMethod.includes('ชำระแล้ว') || curr.paymentMethod.includes('ชำระครบแล้ว')) { const remain = debtMap[curr.invoiceId]; if (remain !== undefined && remain > 0.01) { acc[normDate].pending += remain; } } 
            }
            acc[normDate].items.push(curr); return acc;
        }, {});
        
        Object.values(grouped).forEach(group => {
            const card = document.createElement('div'); card.className = "bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden";
            let rows = group.items.map(d => {
                const isDebtPay = d.note === 'ชำระหนี้ค้าง';
                let actions = '';
                let badgeClass = 'bg-gray-100 text-gray-600';
                if(d.paymentMethod.includes('เงินสด')) badgeClass = 'bg-emerald-100 text-emerald-700 border border-emerald-200';
                else if(d.paymentMethod.includes('โอน')) badgeClass = 'bg-blue-100 text-blue-700 border border-blue-200';
                else if(d.paymentMethod.includes('รอชำระ')) badgeClass = 'bg-amber-100 text-amber-700 border border-amber-200';
                if(d.note === 'ชำระหนี้ค้าง') badgeClass = 'bg-purple-100 text-purple-700 border border-purple-200';
                
                let displayStatus = d.note === 'ชำระหนี้ค้าง' ? 'รับชำระหนี้' : d.paymentMethod;
                if(d.paymentMethod.includes('รอชำระ') || d.paymentMethod.includes('ชำระแล้ว') || d.paymentMethod.includes('ชำระครบแล้ว')) {
                    const remain = debtMap[d.invoiceId];
                    if(remain !== undefined && remain > 0.01) { displayStatus = `<span class="block leading-tight mb-0.5">รอชำระ</span><span class="block text-red-600 font-bold">(${remain.toLocaleString('th-TH')})</span>`; badgeClass = 'bg-red-50 text-red-700 border border-red-200'; }
                    else if(remain !== undefined && remain <= 0.01) { displayStatus = `<span class="text-emerald-600 font-bold flex items-center gap-1 justify-center"><i class="fa-solid fa-check-circle"></i> ชำระครบแล้ว</span>`; badgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-100'; }
                }
                
                return `<tr class="hover:bg-gray-50 border-b border-gray-100 last:border-0 ${isDebtPay ? 'bg-purple-50/50':''}">
                    <td class="p-3 w-[20%] text-xs font-mono text-gray-400"><div class="font-bold text-gray-600">${d.time}</div>${d.invoiceId}</td>
                    <td class="p-3 w-[35%] font-medium text-gray-700">
                        ${d.customerName}
                        ${d.items && !isDebtPay ? `<div class="text-[11px] text-gray-500 font-normal mt-0.5 leading-tight">${d.items}</div>` : ''}
                    </td>
                    <td class="p-3 w-[20%] text-right font-bold text-base ${isDebtPay ? 'text-purple-600':''}">${d.totalAmount.toLocaleString('th-TH')}</td>
                    <td class="p-3 w-[25%] text-right text-xs">
                        <span class="px-3 py-1.5 rounded-xl ${badgeClass} inline-block font-medium shadow-sm">${displayStatus}</span>
                        ${!isDebtPay ? `<button type="button" onclick="app.startReviseInvoice('${d.invoiceId}')" class="mt-1 block ml-auto text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-lg"><i class="fa-solid fa-pen-to-square"></i> แก้ไขบิล</button>` : ''}
                    </td>
                </tr>`;
            }).join('');
            
            card.innerHTML = `<div class="bg-gradient-to-r from-gray-50 to-white px-5 py-4 border-b border-gray-100 flex justify-between items-center"><span class="font-bold text-gray-700 flex items-center gap-2 text-lg"><i class="fa-regular fa-calendar-check text-emerald-500"></i> ${group.date}</span><div class="text-sm flex gap-4 bg-white px-3 py-1.5 rounded-lg border border-gray-100 shadow-sm"><span class="font-bold text-gray-500">รอชำระ: <span class="text-amber-600">${group.pending.toLocaleString('th-TH')}</span></span><div class="w-px h-4 bg-gray-200"></div><span class="font-bold text-emerald-600">ขายรวม: ${group.total.toLocaleString('th-TH')}</span></div></div><table class="w-full text-sm"><tbody>${rows}</tbody></table>`;
            container.appendChild(card);
        });
    },

    printDailyReport() {
        const targetDate = document.getElementById('print-specific-date').value;
        if (!targetDate) { return Swal.fire('แจ้งเตือน', 'กรุณาเลือกวันที่ต้องการพิมพ์รายงาน', 'warning'); }
        const filtered = this.data.reportData.filter(d => d.date === targetDate);
        if (filtered.length === 0) { const dateParts = targetDate.split('-'); return Swal.fire('ไม่มีข้อมูล', `ไม่พบรายการยอดขายในวันที่ ${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`, 'warning'); }

        const printWindow = window.open('', '_blank');
        if(!printWindow) return Swal.fire('แจ้งเตือน', 'กรุณาอนุญาต Pop-up', 'warning');
        printWindow.document.write('<html><body><h2 style="text-align:center;margin-top:20%;font-family:sans-serif;color:#555;">กำลังเตรียมเอกสาร...</h2></body></html>');

        const debtMap = this.getGlobalDebtMap();
        const [y, m, day] = targetDate.split('-'); const dateStr = `${day}/${m}/${y.substring(2)} (ประจำวัน)`;

        const printerType = safeStorage.getItem('pos_printer_type') || '107mm';
        let sorted = [...filtered].sort((a,b) => a.time.localeCompare(b.time)); let index = 1; let totalSales = 0; let html = '';

        if (printerType === '107mm') {
            let thermalRows = '';
            sorted.forEach(d => {
                let status = d.paymentMethod; let amount = d.totalAmount; let isDebtPayment = d.note === 'ชำระหนี้ค้าง';
                if (isDebtPayment) { status = '(จ่ายหนี้)'; } 
                else if (d.paymentMethod.includes('รอชำระ') || d.paymentMethod.includes('ชำระแล้ว') || d.paymentMethod.includes('ชำระครบแล้ว')) { const debtInfo = debtMap[d.invoiceId]; if (debtInfo && debtInfo.remain > 0.01) status = `(ค้าง ${debtInfo.remain.toLocaleString('th-TH')})`; else status = '(จ่ายครบ)'; } 
                else if (status.includes('โอน')) { status = '(โอน)'; } else if (status.includes('เงินสด')) { status = '(สด)'; }
                if(!isDebtPayment) totalSales += amount;
                
                const displayItems = (d.items && !isDebtPayment) ? `<div style="font-size: 13px; color: #444; margin-top: 2px;">${d.items}</div>` : '';
                
                thermalRows += `<tr><td style="padding: 6px 0; border-bottom: 1px dotted #888;"><div style="font-weight: bold; font-size: 16px;">${d.time} | ${d.customerName}</div>${displayItems}<div style="font-size: 13px; color: #666; margin-top: 2px;">${d.invoiceId} ${status}</div></td><td style="padding: 6px 0; border-bottom: 1px dotted #888; text-align: right; font-size: 18px; font-weight: bold; vertical-align: top;">${amount.toLocaleString('th-TH')}</td></tr>`;
            });
            html = `<div style="width: 100mm; padding: 5mm; box-sizing: border-box; font-family: 'Prompt', sans-serif; color: #000;"><div style="text-align: center; font-size: 26px; font-weight: bold; margin-bottom: 5px;">รายงานยอดขาย</div><div style="text-align: center; font-size: 18px; margin-bottom: 15px;">วันที่: ${dateStr}</div><table style="width: 100%; border-collapse: collapse; margin-bottom: 15px;"><thead><tr><th style="text-align: left; border-bottom: 2px solid #000; padding-bottom: 5px; font-size: 18px;">รายการบิล</th><th style="text-align: right; border-bottom: 2px solid #000; padding-bottom: 5px; font-size: 18px;">ยอดเงิน</th></tr></thead><tbody>${thermalRows}</tbody></table><div style="border-top: 3px double #000; border-bottom: 3px double #000; padding: 15px 0; text-align: center;"><div style="font-size: 18px; margin-bottom: 5px;">ยอดขายสุทธิ (ไม่รวมรับหนี้)</div><div style="font-size: 32px; font-weight: bold;">${totalSales.toLocaleString('th-TH')}</div></div></div>`;
        } else {
            let normalRows = '';
            sorted.forEach(d => {
                let status = d.paymentMethod; let amount = d.totalAmount; let isDebtPayment = d.note === 'ชำระหนี้ค้าง';
                if (isDebtPayment) { status = 'รับชำระหนี้ (' + d.paymentMethod + ')'; } 
                else if (d.paymentMethod.includes('รอชำระ') || d.paymentMethod.includes('ชำระแล้ว') || d.paymentMethod.includes('ชำระครบแล้ว')) { const debtInfo = debtMap[d.invoiceId]; if (debtInfo && debtInfo.remain > 0.01) status = `รอชำระ (ค้าง ${debtInfo.remain.toLocaleString('th-TH')} ฿)`; else status = 'ชำระครบแล้ว'; }
                if(!isDebtPayment) totalSales += amount;
                
                const displayItems = (d.items && !isDebtPayment) ? d.items : '-';
                
                normalRows += `<tr><td style="border: 1px solid #374151; padding: 8px; text-align: center;">${index++}</td><td style="border: 1px solid #374151; padding: 8px; text-align: center;">${d.time}</td><td style="border: 1px solid #374151; padding: 8px; text-align: left;">${d.customerName}</td><td style="border: 1px solid #374151; padding: 8px; text-align: left; font-size: 11px;">${displayItems}</td><td style="border: 1px solid #374151; padding: 8px; text-align: center;">${d.invoiceId}</td><td style="border: 1px solid #374151; padding: 8px; text-align: right;">${amount.toLocaleString('th-TH')}</td><td style="border: 1px solid #374151; padding: 8px; text-align: center;">${status}</td></tr>`;
            });
            html = `<div style="font-family: 'Prompt', sans-serif; padding: 20px; color: #000; max-width: 900px; margin: 0 auto;"><h2 style="text-align: center; font-size: 22px; margin-bottom: 5px;">รายงานยอดขายประจำวัน</h2><p style="text-align: center; font-size: 14px; margin-bottom: 20px;">ร้าน ผลไม้ By เจ๊เนาว์<br>วันที่: ${dateStr}</p><table style="width: 100%; border-collapse: collapse; font-size: 13px;"><thead><tr style="background-color: #f3f4f6;"><th style="border: 1px solid #374151; padding: 8px; width: 5%;">ลำดับ</th><th style="border: 1px solid #374151; padding: 8px; width: 10%;">เวลา</th><th style="border: 1px solid #374151; padding: 8px; width: 15%;">ชื่อลูกค้า</th><th style="border: 1px solid #374151; padding: 8px; width: 35%;">รายการสินค้า</th><th style="border: 1px solid #374151; padding: 8px; width: 12%;">เลขบิล</th><th style="border: 1px solid #374151; padding: 8px; width: 10%;">จำนวนเงิน</th><th style="border: 1px solid #374151; padding: 8px; width: 13%;">สถานะ</th></tr></thead><tbody>${normalRows}</tbody></table><div style="text-align: right; margin-top: 20px; font-size: 16px; font-weight: bold;">รวมยอดขาย (ไม่รวมรับชำระหนี้): <span style="text-decoration: underline;">${totalSales.toLocaleString('th-TH')}</span> บาท</div></div>`;
        }
        this.printHtmlPopup(printWindow, html);
    },

    parseItemEntries(itemsStr) {
        if (!itemsStr) return [];
        const entries = [];
        // จับรูปแบบ: ชื่อผลไม้ [น้ำหนัก...] (จำนวนxราคา)
        const regex = /(?:^|,\s*)([^,\[\(]+?)(?:\s*\[[^\]]*\])?\s*\(([\d.]+)\s*x\s*([\d.]+)\)/g;
        let match;
        while ((match = regex.exec(itemsStr)) !== null) {
            const name = match[1].trim();
            const qty = parseFloat(match[2]) || 0;
            const price = parseFloat(match[3]) || 0;
            if (name) {
                entries.push({ name, qty, price, amount: qty * price });
            }
        }
        return entries;
    },

    async openDashboard() {
        if (this.data.reportData.length === 0) await this.loadReport(); 
        
        // เตรียมรายชื่อลูกค้า
        this.updateCustomerDatalist();
        document.getElementById('dash-customer-filter').value = ''; 

        // เตรียมชนิด/ประเภทผลไม้ (ดึงจากสต็อกสินค้า + ประวัติการขาย)
        const fruitSelect = document.getElementById('dash-fruit-filter');
        const fruitSet = new Set();
        (this.data.products || []).forEach(p => { if (p.name) fruitSet.add(p.name.trim()); });
        this.data.reportData.forEach(d => {
            if (d.note !== 'ชำระหนี้ค้าง' && d.items) {
                const entries = this.parseItemEntries(d.items);
                entries.forEach(e => { if (e.name) fruitSet.add(e.name); });
            }
        });
        const sortedFruits = Array.from(fruitSet).sort((a, b) => a.localeCompare(b, 'th'));
        fruitSelect.innerHTML = `<option value="">ทั้งหมด (ทุกชนิด)</option>` + sortedFruits.map(f => `<option value="${f}">${f}</option>`).join('');
        fruitSelect.value = '';

        ui.openModal('analysis-modal'); 
        this.setDashFilter('month'); 
    },

    setDashFilter(filterType) {
        this.currentDashFilter = filterType;
        document.querySelectorAll('.dash-btn-filter').forEach(btn => btn.className = 'dash-btn-filter px-3 py-1.5 rounded-full border bg-gray-50 text-gray-600 hover:bg-indigo-50 font-medium transition-colors');
        const activeBtn = document.getElementById(`btn-dash-${filterType}`);
        if(activeBtn) activeBtn.className = 'dash-btn-filter px-3 py-1.5 rounded-full border bg-indigo-50 text-indigo-600 border-indigo-200 font-bold shadow-sm transition-colors';

        const localNow = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000));
        let startDate = ''; let endDate = localNow.toISOString().slice(0, 10);
        if (filterType === 'today') startDate = endDate;
        else if (filterType === 'week') { const p = new Date(localNow); p.setDate(localNow.getDate() - 6); startDate = p.toISOString().slice(0, 10); } 
        else if (filterType === 'month') startDate = endDate.slice(0, 7) + '-01';
        else if (filterType === 'year') startDate = endDate.slice(0, 4) + '-01-01';
        else if (filterType === 'custom') { startDate = document.getElementById('dash-start-date').value; endDate = document.getElementById('dash-end-date').value || '9999-12-31'; }
        if (filterType !== 'custom') { document.getElementById('dash-start-date').value = startDate; document.getElementById('dash-end-date').value = endDate; }
        this.renderDashboardFromFilter();
    },

    renderDashboardFromFilter() { 
        const sDate = document.getElementById('dash-start-date').value; 
        const eDate = document.getElementById('dash-end-date').value || '9999-12-31'; 
        const custFilter = document.getElementById('dash-customer-filter').value; 
        const fruitFilter = document.getElementById('dash-fruit-filter').value;
        this.renderDashboard(sDate, eDate, custFilter, fruitFilter); 
    },
    extractVolume(itemsStr, fruitFilter = '') { 
        let vol = 0; 
        if(!itemsStr) return vol; 
        const entries = this.parseItemEntries(itemsStr);
        if (entries.length > 0) {
            entries.forEach(e => {
                if (!fruitFilter || e.name === fruitFilter) vol += e.qty;
            });
        } else if (!fruitFilter) {
            const regex = /\(([\d.]+)\s*x\s*[\d.]+\)/g; let match; 
            while ((match = regex.exec(itemsStr)) !== null) { vol += parseFloat(match[1]) || 0; } 
        }
        return vol; 
    },
    getPrevPeriodDates(filterType, startStr, endStr) {
        if(!startStr || !endStr) return { pStart: '', pEnd: '' }; const s = new Date(startStr), e = new Date(endStr); let ps = new Date(s), pe = new Date(e);
        if(filterType === 'today') { ps.setDate(s.getDate() - 1); pe.setDate(e.getDate() - 1); } else if(filterType === 'week') { ps.setDate(s.getDate() - 7); pe.setDate(e.getDate() - 7); } else if(filterType === 'month') { ps.setMonth(s.getMonth() - 1); pe = new Date(s.getFullYear(), s.getMonth(), 0); } else if(filterType === 'year') { ps.setFullYear(s.getFullYear() - 1); pe.setFullYear(e.getFullYear() - 1); } else { const diffTime = Math.abs(e - s); const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); pe = new Date(s); pe.setDate(s.getDate() - 1); ps = new Date(pe); ps.setDate(pe.getDate() - diffDays); }
        return { pStart: ps.toISOString().slice(0,10), pEnd: pe.toISOString().slice(0,10) };
    },

    getGlobalDebtMap(customerFilter) {
        const debtMap = {}; const custGroups = {};
        let targetData = customerFilter ? this.data.reportData.filter(d => d.customerName === customerFilter) : this.data.reportData;
        targetData.forEach(x => { if(!custGroups[x.customerName]) custGroups[x.customerName] = []; custGroups[x.customerName].push(x); });
        
        Object.values(custGroups).forEach(group => {
            group.sort((a,b) => (a.date + a.time).localeCompare(b.date + b.time)); let generalPool = 0;
            group.forEach(x => { if(x.note !== 'ชำระหนี้ค้าง' && (x.paymentMethod.includes('รอชำระ') || x.paymentMethod.includes('ชำระแล้ว') || x.paymentMethod.includes('ชำระครบแล้ว'))) debtMap[x.invoiceId] = { name: x.customerName, remain: x.totalAmount, date: x.date }; });
            group.forEach(x => {
                if(x.note === 'ชำระหนี้ค้าง') {
                    let allocatedAmount = 0; const match = x.items.match(/\[(.*?)\]/);
                    if (match) { match[1].split(',').forEach(alloc => { const [inv, amtStr] = alloc.split(':'); const amt = parseFloat(amtStr); if (inv && !isNaN(amt) && inv !== 'OVERPAYMENT' && debtMap[inv]) { debtMap[inv].remain = Math.round((debtMap[inv].remain - amt) * 100) / 100; allocatedAmount += amt; } }); }
                    generalPool += (x.totalAmount - allocatedAmount); generalPool = Math.round(generalPool * 100) / 100;
                }
            });
            group.forEach(x => { if(x.note !== 'ชำระหนี้ค้าง' && (x.paymentMethod.includes('รอชำระ') || x.paymentMethod.includes('ชำระแล้ว') || x.paymentMethod.includes('ชำระครบแล้ว'))) { if (debtMap[x.invoiceId] && debtMap[x.invoiceId].remain > 0.01 && generalPool > 0.01) { const deduct = Math.min(debtMap[x.invoiceId].remain, generalPool); debtMap[x.invoiceId].remain = Math.round((debtMap[x.invoiceId].remain - deduct) * 100) / 100; generalPool = Math.round((generalPool - deduct) * 100) / 100; } } });
        });
        return debtMap;
    },

    calcPeriodStats(data, start, end, customerFilter, fruitFilter = '') {
        let rev = 0, vol = 0, productRev = 0, cashCollected = 0, cashSales = 0, cashDebt = 0; 
        const trendMap = {}, custStats = {}, debtPaidByCust = {}; 
        let minPrice = Infinity, maxPrice = -Infinity;
        
        const filtered = data.filter(d => { 
            if (start && d.date < start) return false; 
            if (end && d.date > end) return false; 
            if (customerFilter && d.customerName !== customerFilter) return false; 
            if (fruitFilter) {
                if (d.note === 'ชำระหนี้ค้าง') return false;
                const entries = this.parseItemEntries(d.items);
                if (!entries.some(e => e.name === fruitFilter)) return false;
            }
            return true; 
        });

        let effStart = start; 
        let localNow = new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().slice(0, 10); 
        let effEnd = (end === '9999-12-31' || !end) ? localNow : end;
        if (!effStart && data.length > 0) effStart = data.reduce((m, d) => d.date < m ? d.date : m, data[0].date);
        if (effStart && effEnd) { 
            let [sY, sM, sD] = effStart.split('-'); let curr = new Date(sY, sM - 1, sD); 
            let [eY, eM, eD] = effEnd.split('-'); let last = new Date(eY, eM - 1, eD); 
            while (curr <= last) { 
                const dStr = curr.getFullYear() + '-' + String(curr.getMonth() + 1).padStart(2, '0') + '-' + String(curr.getDate()).padStart(2, '0'); 
                trendMap[dStr] = { rev: 0, vol: 0 }; 
                curr.setDate(curr.getDate() + 1); 
            } 
        }

        filtered.forEach(d => {
            if (!trendMap[d.date]) trendMap[d.date] = { rev: 0, vol: 0 };
            if (d.note === 'ชำระหนี้ค้าง') { 
                cashCollected += d.totalAmount; cashDebt += d.totalAmount; 
                if(!debtPaidByCust[d.customerName]) debtPaidByCust[d.customerName] = 0; 
                debtPaidByCust[d.customerName] += d.totalAmount; 
            } else {
                const entries = this.parseItemEntries(d.items);
                let currentVol = 0, currentProdRev = 0, currentBillRev = 0;

                if (fruitFilter) {
                    entries.filter(e => e.name === fruitFilter).forEach(e => {
                        currentVol += e.qty;
                        currentProdRev += e.amount;
                        if (e.price < minPrice) minPrice = e.price;
                        if (e.price > maxPrice) maxPrice = e.price;
                    });
                    currentBillRev = currentProdRev;
                } else {
                    currentBillRev = d.totalAmount;
                    if (entries.length > 0) {
                        entries.forEach(e => {
                            currentVol += e.qty;
                            currentProdRev += e.amount;
                            if (e.price < minPrice) minPrice = e.price;
                            if (e.price > maxPrice) maxPrice = e.price;
                        });
                    } else {
                        const regex = /\(([\d.]+)\s*x\s*([\d.]+)\)/g; let match;
                        while ((match = regex.exec(d.items)) !== null) { 
                            const q = parseFloat(match[1]) || 0; const p = parseFloat(match[2]) || 0; 
                            currentVol += q; currentProdRev += (q * p); 
                        }
                        if (currentVol > 0) { 
                            const unitPrice = currentProdRev / currentVol; 
                            if(unitPrice < minPrice) minPrice = unitPrice; 
                            if(unitPrice > maxPrice) maxPrice = unitPrice; 
                        }
                    }
                }

                rev += currentBillRev;
                vol += currentVol; 
                productRev += currentProdRev; 
                trendMap[d.date].rev += currentBillRev; 
                trendMap[d.date].vol += currentVol;

                if (d.paymentMethod.includes('เงินสด') || d.paymentMethod.includes('โอน')) { 
                    cashCollected += currentBillRev; cashSales += currentBillRev; 
                }
                if(!custStats[d.customerName]) custStats[d.customerName] = { rev: 0, vol: 0, cashAmt: 0, creditAmt: 0 };
                custStats[d.customerName].rev += currentBillRev; 
                custStats[d.customerName].vol += currentVol;
                if (d.paymentMethod.includes('เงินสด') || d.paymentMethod.includes('โอน')) custStats[d.customerName].cashAmt += currentBillRev;
                if (d.paymentMethod.includes('รอชำระ') || d.paymentMethod.includes('ชำระแล้ว') || d.paymentMethod.includes('ชำระครบแล้ว')) custStats[d.customerName].creditAmt += currentBillRev;
            }
        });
        if(minPrice === Infinity) { minPrice = 0; maxPrice = 0; }
        return { rev, vol, productRev, cashCollected, cashSales, cashDebt, minPrice, maxPrice, trendMap, custStats, debtPaidByCust, filtered };
    },

    renderDashboard(startDate, endDate, customerFilter = '', fruitFilter = '') {
        const cur = this.calcPeriodStats(this.data.reportData, startDate, endDate, customerFilter, fruitFilter);
        const avgPrice = cur.vol > 0 ? (cur.productRev / cur.vol) : 0;
        const prevDates = this.getPrevPeriodDates(this.currentDashFilter, startDate, endDate);
        const prev = this.calcPeriodStats(this.data.reportData, prevDates.pStart, prevDates.pEnd, customerFilter, fruitFilter);

        const calcTrend = (c, p) => {
            if(p === 0) return c > 0 ? { val: '+100', class: 'trend-up', icon: '▲' } : { val: '-', class: 'trend-flat', icon: '-' };
            const diff = ((c - p) / p) * 100;
            if(diff > 0) return { val: '+' + diff.toFixed(1), class: 'trend-up', icon: '▲' }; if(diff < 0) return { val: diff.toFixed(1), class: 'trend-down', icon: '▼' }; return { val: '0', class: 'trend-flat', icon: '-' };
        };

        const tRev = calcTrend(cur.rev, prev.rev), tVol = calcTrend(cur.vol, prev.vol), tCash = calcTrend(cur.cashCollected, prev.cashCollected);

        document.getElementById('dash-kpi-revenue').innerText = cur.rev.toLocaleString('th-TH', {maximumFractionDigits:0}); 
        document.getElementById('dash-trend-rev').innerHTML = `${tRev.icon} ${tRev.val}%`; 
        document.getElementById('dash-trend-rev').className = `text-[10px] font-bold px-1.5 py-0.5 rounded-md ${tRev.class}`;
        const revSubEl = document.getElementById('dash-kpi-rev-sub');
        if (revSubEl) revSubEl.innerText = fruitFilter ? `เฉพาะยอดขาย "${fruitFilter}" (ไม่รวมมัดจำ/ส่วนลดบิล)` : 'บาท (ไม่รวมรับชำระหนี้)';

        document.getElementById('dash-kpi-volume').innerText = cur.vol.toLocaleString('th-TH', {maximumFractionDigits:1}); 
        document.getElementById('dash-trend-vol').innerHTML = `${tVol.icon} ${tVol.val}%`; 
        document.getElementById('dash-trend-vol').className = `text-[10px] font-bold px-1.5 py-0.5 rounded-md ${tVol.class}`;
        document.getElementById('dash-kpi-avgprice').innerText = avgPrice.toLocaleString('th-TH', {maximumFractionDigits:2}); 
        document.getElementById('dash-min-price').innerText = cur.minPrice.toLocaleString('th-TH', {maximumFractionDigits:0}); 
        document.getElementById('dash-max-price').innerText = cur.maxPrice.toLocaleString('th-TH', {maximumFractionDigits:0});
        document.getElementById('dash-kpi-cash').innerText = cur.cashCollected.toLocaleString('th-TH', {maximumFractionDigits:0}); 
        document.getElementById('dash-trend-cash').innerHTML = `${tCash.icon} ${tCash.val}%`; 
        document.getElementById('dash-trend-cash').className = `text-[10px] font-bold px-1.5 py-0.5 rounded-md ${tCash.class}`;
        document.getElementById('dash-cash-sales').innerText = cur.cashSales.toLocaleString('th-TH', {maximumFractionDigits:0}); 
        document.getElementById('dash-cash-debt').innerText = cur.cashDebt.toLocaleString('th-TH', {maximumFractionDigits:0});

        const debtMap = this.getGlobalDebtMap(customerFilter);
        let totalGlobalDebt = 0; const debtorBalances = {};
        Object.values(debtMap).forEach(d => {
            if (d.remain > 0.01) {
                totalGlobalDebt += d.remain;
                if(!debtorBalances[d.name]) debtorBalances[d.name] = { total: 0, oldestDate: d.date, billCount: 0 };
                debtorBalances[d.name].total += d.remain; debtorBalances[d.name].billCount += 1;
                if(d.date < debtorBalances[d.name].oldestDate) debtorBalances[d.name].oldestDate = d.date;
            }
        });
        document.getElementById('dash-kpi-debt').innerText = totalGlobalDebt.toLocaleString('th-TH', {maximumFractionDigits:0});

        const custHistory = {};
        cur.filtered.forEach(d => {
            if (d.note === 'ชำระหนี้ค้าง') return; 
            const name = d.customerName || 'ไม่ระบุชื่อ';
            if (!custHistory[name]) { custHistory[name] = { name: name, rev: 0, vol: 0, cash: 0, transfer: 0, credit: 0, other: 0 }; }
            const c = custHistory[name]; 
            
            let itemRev = d.totalAmount;
            if (fruitFilter) {
                const entries = this.parseItemEntries(d.items);
                itemRev = entries.filter(e => e.name === fruitFilter).reduce((s, e) => s + e.amount, 0);
            }

            c.rev += itemRev; 
            c.vol += this.extractVolume(d.items, fruitFilter);
            if (d.paymentMethod.includes('โอน')) c.transfer += itemRev; 
            else if (d.paymentMethod.includes('เงินสด')) c.cash += itemRev; 
            else if (d.paymentMethod.includes('รอชำระ') || d.paymentMethod.includes('ชำระแล้ว') || d.paymentMethod.includes('ชำระครบแล้ว')) c.credit += itemRev; 
            else c.other += itemRev; 
        });

        const topCustomers = Object.values(custHistory).sort((a, b) => b.rev - a.rev).slice(0, 10);
        document.getElementById('dash-top-customers').innerHTML = topCustomers.length ? topCustomers.map(c => {
            const total = c.rev > 0 ? c.rev : 1; const transferPct = (c.transfer / total) * 100; const cashPct = (c.cash / total) * 100; const creditPct = (c.credit / total) * 100; const otherPct = (c.other / total) * 100;
            const payBar = `<div class="group relative w-24 mx-auto cursor-help"><div class="flex h-2 w-full bg-gray-100 rounded-full overflow-hidden shadow-inner">${transferPct > 0 ? `<div style="width: ${transferPct}%" class="bg-blue-500"></div>` : ''}${cashPct > 0 ? `<div style="width: ${cashPct}%" class="bg-emerald-500"></div>` : ''}${creditPct > 0 ? `<div style="width: ${creditPct}%" class="bg-amber-400"></div>` : ''}${otherPct > 0 ? `<div style="width: ${otherPct}%" class="bg-gray-400"></div>` : ''}</div></div>`;
            return `<tr class="hover:bg-indigo-50/30 transition-colors"><td class="px-3 py-2 font-medium text-gray-700">${c.name}</td><td class="px-3 py-2 text-right font-bold text-indigo-600">${c.rev.toLocaleString('th-TH', {maximumFractionDigits: 0})}</td><td class="px-3 py-2 text-center text-gray-600">${c.vol.toLocaleString('th-TH', {maximumFractionDigits: 1})}</td><td class="px-3 py-2 text-center align-middle">${payBar}</td></tr>`;
        }).join('') : `<tr><td colspan="4" class="px-3 py-4 text-center text-gray-400 italic">ไม่มีข้อมูลการซื้อขายในช่วงเวลานี้</td></tr>`;
        
        const todayObj = new Date();
        const topDebtors = Object.entries(debtorBalances).map(([name, data]) => ({ name, amt: data.total, date: data.oldestDate, billCount: data.billCount })).sort((a,b) => b.amt - a.amt).slice(0, 10);
        document.getElementById('dash-top-debtors').innerHTML = topDebtors.length ? topDebtors.map(d => {
            const [y, m, day] = d.date.split('-'); const bDate = new Date(y, m - 1, day);
            const diffDays = Math.floor((todayObj.getTime() - bDate.getTime()) / (1000 * 60 * 60 * 24));
            let daysHtml = diffDays > 7 ? `<span class="bg-red-100 text-red-700 px-2 py-1 rounded font-bold">${diffDays} วัน</span>` : (diffDays > 0 ? `<span class="bg-amber-100 text-amber-700 px-2 py-1 rounded font-bold">${diffDays} วัน</span>` : `<span class="text-gray-500 font-medium">วันนี้</span>`);
            const billCountHtml = `<span class="bg-blue-100 text-blue-700 px-2.5 py-0.5 rounded-lg text-xs font-bold">${d.billCount} บิล</span>`;
            return `<tr class="hover:bg-red-50/50"><td class="px-3 py-2 font-medium text-gray-700 flex items-center justify-between"><span>${d.name}</span><div class="flex items-center gap-1"><button onclick="app.printDebtStatement('${d.name}')" title="พิมพ์ใบแจ้งหนี้" class="text-blue-500 hover:text-blue-700 px-1.5 py-0.5 rounded hover:bg-blue-50"><i class="fa-solid fa-print text-xs"></i></button><button onclick="app.shareDebtStatement('${d.name}')" title="แชร์รูปใบแจ้งหนี้" class="text-[#06C755] hover:text-[#05b54c] px-1.5 py-0.5 rounded hover:bg-emerald-50"><i class="fa-brands fa-line text-xs"></i></button></div></td><td class="px-3 py-2 text-right font-bold text-red-500">${d.amt.toLocaleString('th-TH')}</td><td class="px-3 py-2 text-center">${billCountHtml}</td><td class="px-3 py-2 text-center text-xs">${daysHtml}</td></tr>`;
        }).join('') : `<tr><td colspan="4" class="px-3 py-4 text-center text-gray-400 italic">ไม่มียอดหนี้ค้างชำระ</td></tr>`;
        
        let payCash = 0, payTransfer = 0, payCredit = 0;
        cur.filtered.forEach(d => {
            if(d.note === 'ชำระหนี้ค้าง') { 
                if(d.paymentMethod.includes('เงินสด')) payCash += d.totalAmount; 
                else if(d.paymentMethod.includes('โอน')) payTransfer += d.totalAmount; 
            } else { 
                let amtVal = d.totalAmount;
                if (fruitFilter) {
                    const entries = this.parseItemEntries(d.items);
                    amtVal = entries.filter(e => e.name === fruitFilter).reduce((s, e) => s + e.amount, 0);
                }
                if(d.paymentMethod.includes('เงินสด')) payCash += amtVal; 
                else if(d.paymentMethod.includes('โอน')) payTransfer += amtVal; 
                else if(d.paymentMethod.includes('รอชำระ') || d.paymentMethod.includes('ชำระแล้ว') || d.paymentMethod.includes('ชำระครบแล้ว')) { 
                    if (fruitFilter) {
                        payCredit += amtVal;
                    } else {
                        const remain = debtMap[d.invoiceId] ? debtMap[d.invoiceId].remain : 0; 
                        payCredit += remain; 
                    }
                } 
            }
        });

        const bankStats = {};
        cur.filtered.forEach(d => {
            if (d.paymentMethod && d.paymentMethod.includes('โอน')) {
                let bankName = 'ไม่ระบุบัญชี'; const match = d.paymentMethod.match(/โอน\((.*?)\)/);
                if (match && match[1]) bankName = match[1].trim(); else if (d.paymentMethod === 'โอน (QR Code)') bankName = 'โอน (QR Code)'; 
                if (!bankStats[bankName]) bankStats[bankName] = { count: 0, amount: 0 };
                let amtVal = d.totalAmount;
                if (fruitFilter && d.note !== 'ชำระหนี้ค้าง') {
                    const entries = this.parseItemEntries(d.items);
                    amtVal = entries.filter(e => e.name === fruitFilter).reduce((s, e) => s + e.amount, 0);
                }
                bankStats[bankName].count += 1; bankStats[bankName].amount += amtVal;
            }
        });

        const bankList = Object.entries(bankStats).map(([name, data]) => ({ name, count: data.count, amount: data.amount })).sort((a, b) => b.amount - a.amount);
        document.getElementById('dash-bank-transfers').innerHTML = bankList.length ? bankList.map(b => {
            let level1 = 0; if (b.count >= 2930) level1 = 2; else if (b.count >= 2900) level1 = 1; 
            let level2 = 0; if (b.count >= 380 && b.amount >= 1900000) level2 = 2; else if (b.count >= 360 && b.amount >= 1800000) level2 = 1; 
            let finalLevel = Math.max(level1, level2);
            let rowClass = "hover:bg-blue-50/50", iconClass = "text-blue-300", textClassCount = "text-gray-600", textClassAmount = "text-blue-600", alertHtml = "";
            if (finalLevel === 2) { rowClass = "bg-red-50 hover:bg-red-100 border-l-4 border-red-500"; iconClass = "text-red-500 animate-pulse"; textClassCount = "text-red-600"; textClassAmount = "text-red-600"; alertHtml = `<div class="mt-1"><span class="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded shadow-sm animate-pulse cursor-help"><i class="fa-solid fa-triangle-exclamation"></i> เสี่ยงสูงมาก</span></div>`; } 
            else if (finalLevel === 1) { rowClass = "bg-orange-50 hover:bg-orange-100 border-l-4 border-orange-400"; iconClass = "text-orange-400"; textClassCount = "text-orange-600"; textClassAmount = "text-orange-600"; alertHtml = `<div class="mt-1"><span class="bg-orange-400 text-white text-[9px] px-1.5 py-0.5 rounded shadow-sm cursor-help"><i class="fa-solid fa-circle-exclamation"></i> เฝ้าระวัง</span></div>`; }
            return `<tr class="${rowClass} transition-colors"><td class="px-3 py-3 font-medium ${finalLevel > 0 ? 'text-gray-800' : 'text-gray-700'}"><div class="flex items-start"><i class="fa-solid fa-building-columns ${iconClass} mr-2 mt-1"></i><div>${b.name}${alertHtml}</div></div></td><td class="px-3 py-3 text-center ${textClassCount} font-bold">${b.count.toLocaleString()}</td><td class="px-3 py-3 text-right font-bold ${textClassAmount}">${b.amount.toLocaleString('th-TH')}</td></tr>`;
        }).join('') : `<tr><td colspan="3" class="px-3 py-4 text-center text-gray-400 italic">ไม่มีรายการโอนเงินในรอบเวลานี้</td></tr>`;

        this.renderDashCharts(cur.trendMap, payCash, payTransfer, payCredit);
    },

    renderDashCharts(trendMap, cash, transfer, credit) {
        const dates = Object.keys(trendMap).sort();
        const thDates = dates.map(d => { const [y,m,day] = d.split('-'); return `${day}/${m}`; });
        const revData = dates.map(d => trendMap[d].rev);
        const volData = dates.map(d => trendMap[d].vol);

        const ctxTrend = document.getElementById('dashTrendChart');
        if (!ctxTrend) return;
        const ctx = ctxTrend.getContext('2d');
        if(this.dashTrendChartInst) this.dashTrendChartInst.destroy();
        
        const gradientRev = ctx.createLinearGradient(0, 0, 0, 400); gradientRev.addColorStop(0, 'rgba(16, 185, 129, 0.4)'); gradientRev.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
        const gradientVol = ctx.createLinearGradient(0, 0, 0, 400); gradientVol.addColorStop(0, 'rgba(99, 102, 241, 0.4)'); gradientVol.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

        this.dashTrendChartInst = new Chart(ctx, {
            type: 'line',
            data: { labels: thDates, datasets: [ { label: 'ยอดขาย (บาท)', data: revData, borderColor: '#10b981', backgroundColor: gradientRev, borderWidth: 3, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: '#ffffff', pointBorderColor: '#10b981', pointBorderWidth: 2, yAxisID: 'y', fill: true, tension: 0.4, hidden: false }, { label: 'ปริมาณ (หน่วย)', data: volData, borderColor: '#6366f1', backgroundColor: gradientVol, borderWidth: 3, pointRadius: 0, pointHoverRadius: 6, pointBackgroundColor: '#ffffff', pointBorderColor: '#6366f1', pointBorderWidth: 2, yAxisID: 'y', fill: true, tension: 0.4, hidden: true } ] },
            options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 10, font: { family: "'Prompt', sans-serif", size: 12, weight: 'bold' }, color: '#4b5563' } } }, scales: { x: { grid: { display: false } }, y: { display: true, position: 'left' } } }
        });

        const ctxPayEl = document.getElementById('dashPaymentChart');
        if (!ctxPayEl) return;
        const ctxPay = ctxPayEl.getContext('2d');
        if(this.dashPaymentChartInst) this.dashPaymentChartInst.destroy();
        if (cash === 0 && transfer === 0 && credit === 0) { this.dashPaymentChartInst = new Chart(ctxPay, { type: 'doughnut', data: { labels: ['ไม่มีข้อมูล'], datasets: [{ data: [1], backgroundColor: ['#f3f4f6'] }] }, options: { plugins: { legend: { display: false }, tooltip: { enabled: false } } }}); return; }

        this.dashPaymentChartInst = new Chart(ctxPay, {
            type: 'doughnut', data: { labels: ['เงินสด', 'โอนเงิน', 'เครดิต (แปะโป้ง)'], datasets: [{ data: [cash, transfer, credit], backgroundColor: ['#10b981', '#3b82f6', '#f59e0b'], borderWidth: 2, borderColor: '#ffffff' }] },
            options: { responsive: true, maintainAspectRatio: false, cutout: '65%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, padding: 15, font: { family: "'Prompt', sans-serif", size: 11 }, color: '#4b5563' } } } }
        });
    }
};
window.app = app;

window.onload = () => {
    if(typeof configManager !== 'undefined') configManager.init();
    if(typeof app !== 'undefined') app.init();
    if(typeof pwaManager !== 'undefined') pwaManager.init();
};
