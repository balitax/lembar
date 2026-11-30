# Lembar — Dokumen & PDF (Chrome Extension)

Editor dokumen bergaya Microsoft Word, editor PDF, dan asisten AI (Groq, OpenAI, Gemini, OpenRouter, atau server lokal), semuanya berjalan lokal di browser.

## Instalasi
1. Ekstrak zip ini.
2. Buka `chrome://extensions` lalu aktifkan **Developer mode**.
3. Klik **Load unpacked** dan pilih folder `lembar`.
4. Klik ikon Lembar di toolbar, atau tekan `Alt+Shift+L`.

## Asisten AI
Mendukung **Groq** (tier gratis), **OpenAI**, **Google Gemini**, **OpenRouter**, dan server **kustom** yang kompatibel OpenAI (mis. Ollama atau LM Studio).
1. Di Lembar, klik **Asisten**, lalu ikon gerigi. Pilih penyedia, tempel API key, pilih model, lalu **Simpan**.
   - Groq: buat key di https://console.groq.com/keys (tanpa kartu kredit). Model default `openai/gpt-oss-120b`; kalau limit gratis cepat habis, coba `openai/gpt-oss-20b`.
   - Kustom: isi alamat API, mis. `http://localhost:11434/v1`. Untuk Ollama jalankan dengan `OLLAMA_ORIGINS=chrome-extension://*`. Browser akan meminta izin akses ke alamat itu.
2. Jawaban tampil mengalir dan bisa dihentikan. Perubahan pada dokumen ditampilkan sebagai **diff** (tambahan hijau, hapusan merah) sebelum kamu menekan **Terapkan**.
3. Ketik `/` di kotak pesan untuk perintah cepat: `/koreksi`, `/formal`, `/santai`, `/ringkas`, `/persingkat`, `/perpanjang`, `/terjemah`, `/lanjut`, `/outline`, `/tabel`. Tambahkan instruksi setelah perintah, mis. `/formal untuk surat lamaran`.
4. Percakapan tersimpan per dokumen. Ikon tempat sampah di panel menghapusnya.

Key hanya disimpan di `chrome.storage.local` browser ini. Isi dokumen (atau teks terpilih) dikirim ke penyedia yang kamu pilih hanya saat kamu bertanya ke asisten.

## Bahasa
Antarmuka tersedia dalam **English** (default), **Bahasa Indonesia**, dan **العربية** (tata letak kanan-ke-kiri). Ganti lewat ikon globe di bilah judul; pilihan diingat di browser ini. Asisten AI membalas dalam bahasa antarmuka kecuali kamu menulis dalam bahasa lain. Template dokumen (surat, laporan, notulen) ikut berbahasa pilihan. Teks Arab di dokumen otomatis mengalir kanan-ke-kiri per paragraf, termasuk saat ekspor DOCX.

Terjemahan ada di `js/i18n-data.js` (kunci = teks sumber berbahasa Indonesia). Teks yang belum ada di kamus tampil dalam Bahasa Indonesia.

## Fitur
- **Beranda:** papan klip, Format Painter, font, ukuran, warna, sorotan, sub/superskrip, ubah huruf besar/kecil, list, indentasi, perataan, spasi baris, galeri gaya, Cari/Ganti.
- **Sisipkan:** hentian halaman, tabel, gambar, garis, tautan, header & footer (`{hal}` nomor halaman, `{jml}` jumlah halaman), menu Nomor halaman (posisi dan format), daftar isi, tanggal, simbol.
- **Tata Letak:** margin (termasuk preset skripsi 4-4-3-3), orientasi, ukuran kertas A4/F4/Letter/Legal/A5.
- **Tinjau:** cek ejaan, jumlah kata, bacakan teks, koreksi dan ringkasan AI.
- **Tampilan:** pratinjau cetak (Ctrl+P), zoom, lebar halaman, batas halaman, kertas gelap, mode fokus.
- **File:** template (surat, laporan, notulen), dokumen terbaru, buka DOCX/DOC(HTML)/HTML/TXT/MD/PDF, ekspor DOCX/DOC/PDF/HTML/TXT, cetak.
- **Edit PDF:** teks, pena, sorot, whiteout, kotak/elips/garis/panah, catatan tempel, stempel, gambar, tanda tangan, panel miniatur (urutkan dengan seret, putar, hapus), ekstrak halaman, watermark, gabung PDF, simpan, ambil teks ke dokumen.

## Batasan
- File `.doc` biner lama (Word 97–2003 asli) tidak bisa dibuka. Simpan ulang sebagai `.docx`.
- Impor DOCX mempertahankan struktur (judul, list, tabel, gambar, tebal/miring), tapi tidak semua font dan warna.
- "PDF (unduh langsung)" berisi halaman berupa gambar. Untuk teks yang bisa dipilih, gunakan "PDF via dialog cetak". Header/footer hanya ikut di DOCX, DOC, dan PDF unduh langsung.
- Pembagian halaman di layar berupa garis perkiraan. Hasil akhir mengikuti Word atau penampil PDF.
- Teks asli di dalam PDF tidak bisa diubah langsung: tutup dengan whiteout lalu tambahkan teks, atau gunakan "Ke dokumen". PDF hasil scan tidak punya teks untuk diambil.
- Dokumen tersimpan di browser ini saja. Ekspor ke DOCX untuk cadangan.

## Library (dibundel lokal, sesuai CSP Manifest V3)
mammoth 1.8.0, docx 8.5.0, jsPDF 2.5.1, html2canvas 1.4.1, pdf.js 3.11.174, pdf-lib 1.17.1, DOMPurify 3.1.6, marked 12.0.2.
