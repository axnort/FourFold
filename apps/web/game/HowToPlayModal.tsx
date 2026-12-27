'use client';

import { createCard } from '@card-room/shared';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { PlayingCard } from '@/cards/PlayingCard';
import { Button } from '@/components/ui/button';
import { useGameStore } from '@/stores/useGameStore';

const examples = [
  ['Tunggal', 'Satu kartu. Jika angkanya sama, lambang yang lebih tinggi menang.', [['2', 'S']]],
  [
    'Pasangan',
    'Dua kartu dengan angka yang sama. Jika seri, bandingkan lambang tertinggi.',
    [
      ['7', 'D'],
      ['7', 'H'],
    ],
  ],
  [
    'Trio',
    'Tiga kartu dengan angka yang sama.',
    [
      ['9', 'D'],
      ['9', 'C'],
      ['9', 'S'],
    ],
  ],
  [
    'Boom',
    'Empat kartu dengan angka yang sama. Bisa membuka meja atau melawan Boom yang lebih rendah. Melawan Poker memberi kemenangan langsung.',
    [
      ['Q', 'D'],
      ['Q', 'C'],
      ['Q', 'H'],
      ['Q', 'S'],
    ],
  ],
  [
    'Straight',
    'Lima angka berurutan dengan lambang campuran, tanpa angka 2. Bandingkan kartu tertinggi.',
    [
      ['4', 'D'],
      ['5', 'S'],
      ['6', 'C'],
      ['7', 'H'],
      ['8', 'D'],
    ],
  ],
  [
    'Full House',
    'Satu trio dan satu pasangan. Bandingkan angka trio dulu, lalu angka pasangan.',
    [
      ['5', 'C'],
      ['5', 'H'],
      ['5', 'S'],
      ['K', 'D'],
      ['K', 'S'],
    ],
  ],
  [
    'Flush',
    'Lima kartu dengan lambang yang sama, berurutan atau tidak. Bandingkan angka dari yang tertinggi sampai ada yang berbeda. Jika semua angka sama, lambang lebih tinggi menang.',
    [
      ['4', 'H'],
      ['6', 'H'],
      ['9', 'H'],
      ['J', 'H'],
      ['2', 'H'],
    ],
  ],
] as const;

export function HowToPlayModal() {
  const isOpen = useGameStore((s) => s.isHowToPlayOpen);
  const setOpen = useGameStore((s) => s.setHowToPlayOpen);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Cara Bermain"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-[14px] bg-[#1E2225] border border-[#353B3E] p-5 sm:p-6 text-[#F4F4EF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#2C3135]">
              <div>
                <h2 className="text-lg font-semibold">Cara Bermain</h2>
                <p className="text-xs text-[#9CA3AF]">Capsa Banting untuk 4 pemain</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup panduan"
                className="p-1.5 rounded-[8px] text-[#9CA3AF] hover:text-[#F4F4EF] hover:bg-[#2A2F33] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 pt-4 text-sm text-[#D6DAE0]">
              <section className="space-y-2">
                <h3 className="font-semibold text-[#7DD3A2]">Tujuan permainan</h3>
                <p>
                  Habiskan kartu untuk mengamankan peringkatmu. Pemain yang sudah selesai dilewati.
                  Permainan berakhir saat hanya satu pemain masih memegang kartu. Dialah yang kalah.
                </p>
                <p>
                  Permainan baru bisa dimulai saat tepat 4 pemain sudah terhubung dan siap. Penonton
                  tidak dihitung. Semua 52 kartu dibagikan, masing-masing pemain mendapat 13 kartu
                  termasuk kartu 3.
                </p>
                <p>
                  <strong>Buang semua 3 bersama.</strong> Begitu kartu dibagi, tekan{' '}
                  <strong>Buang semua 3</strong> tanpa menunggu giliran. Dua atau tiga kartu 3
                  dibuang sekaligus. Kartu ini tidak perlu dilawan. Kalau kamu tidak punya 3, cukup
                  tunggu. Setelah 20 detik, sistem membuang sisa kartu 3.
                </p>
                <p>
                  Nama pemegang <strong>3♠ (sekop atau love hitam)</strong> muncul di atas meja.
                  Setelah keempat kartu 3 dibuang, pemain itu bebas membuka dengan kombinasi apa pun
                  yang sah.
                </p>
              </section>
              <section className="rounded-xl bg-[#151719] p-4 space-y-2">
                <h3 className="font-semibold text-[#7DD3A2]">Urutan dari lemah ke kuat</h3>
                <p className="font-mono">4 5 6 7 8 9 10 J Q K A 2</p>
                <p>
                  <span className="text-red-300">♦ Wajik</span> &lt; ♣ Keriting &lt;{' '}
                  <span className="text-red-300">♥ Hati</span> &lt; ♠ Sekop
                </p>
                <p>
                  Untuk kartu tunggal, angka lebih penting daripada lambang. Contohnya, 2♥ bisa
                  dilawan dengan 2♠. Ada pengecualian khusus untuk Boom.
                </p>
              </section>
              <section>
                <h3 className="font-semibold text-[#7DD3A2] mb-2">
                  Kombinasi biasa · Maksimal 5 kartu
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {examples.map(([name, description, cards]) => (
                    <div
                      key={name}
                      className={
                        name === 'Flush'
                          ? 'rounded-xl border border-[#397355] bg-[#152c23] p-3 sm:col-span-2'
                          : 'rounded-xl bg-[#151719] p-3'
                      }
                    >
                      <h4 className="font-semibold text-white">{name}</h4>
                      <div className="flex gap-1 my-2 flex-wrap">
                        {cards.map(([rank, suit]) => (
                          <PlayingCard key={rank + suit} card={createCard(rank, suit)} size="xs" />
                        ))}
                      </div>
                      <p className="text-xs leading-relaxed">{description}</p>
                    </div>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="font-semibold text-[#7DD3A2] mb-2">Giliran dan cara melawan</h3>
                <ul className="list-disc pl-5 space-y-2">
                  <li>
                    Giliran berjalan searah jarum jam. Pilih hingga lima kartu, lalu tekan{' '}
                    <strong>Mainkan</strong>. Tekan <strong>Saran</strong> untuk mendapat saran.
                  </li>
                  <li>
                    <strong>Menang langsung dengan Boom.</strong> Poker adalah kartu angka 2. Lawan
                    satu 2 dengan satu seri Boom (4 kartu), dua 2 dengan dua seri (8 kartu), atau
                    tiga 2 dengan tiga seri (12 kartu). Setiap seri berisi empat kartu berangka
                    sama. Contohnya, lawan 2♥ 2♠ dengan empat 7 dan empat 9 sekaligus. Kamu langsung
                    menang meski masih punya kartu. Hanya aturan ini yang boleh melewati batas lima
                    kartu.
                  </li>
                  <li>
                    Empat kartu 2 adalah Boom biasa. Boom melawan Boom tidak mengakhiri permainan
                    secara otomatis. Kartu 2 dalam Flush atau Full House juga tidak memicu
                    kemenangan langsung.
                  </li>
                  <li>
                    Selain pengecualian tadi, lawan dengan kombinasi sejenis yang lebih kuat.
                    Misalnya, Flush hanya bisa dilawan dengan Flush. Lima kartu berurutan dengan
                    lambang yang sama dihitung sebagai Flush.
                  </li>
                  <li>
                    Tekan <strong>Lewati</strong> untuk melewati giliran. Kamu masih boleh bermain
                    saat giliranmu kembali. Saat membuka meja, kamu wajib bermain.
                  </li>
                  <li>
                    Jika semua lawan melewati giliran, meja dikosongkan. Pemain terakhir yang
                    menurunkan kartu membuka lagi. Jika kartunya habis, giliran berpindah ke pemain
                    berikutnya yang masih punya kartu.
                  </li>
                  <li>
                    Setiap giliran berlangsung <strong>20 detik</strong>. Kalau semua lawan melewati
                    giliran, kamu menang putaran dan bebas membuka meja lagi. Jika 20 detik habis
                    saat kamu membuka kembali, kartu paling kiri otomatis dimainkan sesuai urutan di
                    layar. Saat membuka ronde pertama atau merespons kartu lawan, waktu habis hanya
                    melewati giliran.
                  </li>
                  <li>
                    Saat muncul <strong>Giliranmu</strong>, terdengar dua nada. Tekan ikon pengeras
                    suara untuk mematikan atau menyalakannya. Nama pemain yang sedang mendapat
                    giliran ditandai warna emas. Lingkaran waktu berubah merah saat tersisa 5 detik.
                  </li>
                </ul>
              </section>
              <p>
                Semua lobi tampil di beranda. Pilih <strong>Main</strong> dan masukkan nama untuk
                mengisi kursi kosong. Permainan dimulai setelah 4 pemain siap dan host menekan Start
                Game. Pilih <strong>Tonton</strong> untuk mengikuti lobi hingga pertandingan dimulai
                tanpa kode dan tanpa mengambil kursi. Untuk menonton lewat kode, masukkan kode di{' '}
                <strong>Join Room</strong>, lalu pilih <strong>Watch as spectator</strong>. Pemain
                dan penonton bisa saling mengirim pesan dan membaca riwayat chat room. Kartu di
                tangan tetap pribadi.
              </p>
            </div>

            <div className="pt-5 flex justify-end">
              <Button onClick={() => setOpen(false)}>Mengerti</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
