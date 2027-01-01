# Kapal-angkasa
Genre: 2D Top-Down Tactical Fleet Strategy, Ship-Building Simulation, Space Sandbox
Tema: Hard Sci-Fi, Grand Faction Warfare, Tactical Naval Command, Realistic Space Engineering

Ikhtisar Proyek

Proyek ini adalah game strategi pertempuran dan simulasi luar angkasa 2D top-down yang berfokus pada realisme fisika, perhitungan logika sistem yang ketat, serta simulasi destruksi pada tingkat piksel (pixel-level destruction). Pemain merancang armada kapal dari komponen modular, memberikan perintah komando strategis ke banyak kapal sekaligus, dan terlibat dalam konflik perebutan wilayah antar-puluhan faksi di semesta berskala masif.

Fitur & Mekanik Utama


1. Skala Dunia & Navigasi Sektor

• Ukuran Peta Utama: 5.000 x 5.000 km.
• Pembagian Wilayah: Terbagi menjadi 6.084 sektor yang dapat dijelajahi dan diperebutkan.
• Infrastruktur Sektor: Setiap sektor memiliki stasiun luar angkasa sebagai pusat aktivitas dan titik strategis.
• Dinamika Faksi: Terdapat puluhan faksi aktif yang saling berperang dan memperebutkan kendali atas sektor-sektor yang ada.

2. Sistem Komando Armada

• Kendali Taktis (Non-Manual): Pemain tidak mengemudikan kapal secara manual (direct control), melainkan bertindak sebagai komandan yang memberikan instruksi dan perintah taktis.
• Multi-Unit Control: Pemain dapat mengendalikan dan mengoordinasikan banyak kapal sekaligus dalam satu armada maupun lintas sektor.

3. Konstruksi Kapal Berbasis Sel & Piksel

Kapal dibangun dari susunan komponen yang terikat pada sistem grid sel dengan konversi skala fisik yang konsisten:
• 1 Sel = 16 x 16 piksel
• 1 Sel = 16 meter
• 1 Sel = 256 ton

Klasifikasi & Batas Ukuran Maksimal (Max Build Grid)

Ukuran di bawah ini merupakan batas maksimal area pembangunan (grid), bukan ukuran wajib yang harus dipenuhi:

Kelas Kapal	Batas Maksimal Sel	Dimensi Fisik Maksimal
Kapal Induk (Carrier)	150 x 150 sel	2.400 x 2.400 meter
Kapal Perang (Battleship)	90 x 90 sel	1.440 x 1.440 meter
Kruiser (Cruiser)	70 x 70 sel	1.120 x 1.120 meter
Penghancur (Destroyer)	50 x 50 sel	800 x 800 meter
Fregat (Frigate)	30 x 30 sel	480 x 480 meter
Kapal Tempur (Fighter/Corvette)	20 x 20 sel	320 x 320 meter
Drone	8 x 8 sel	128 x 128 meter

Klasifikasi & Batas Ukuran Maksimal (Max Build Grid)Ekspor ke Spreadsheet

4. Sistem Persenjataan & Komponen Kapal

Perancangan kapal menuntut perhitungan keseimbangan logis antara daya, massa, struktur, dan fungsi taktis:
• Jenis Senjata: Kinetik, Laser, Missile, Plasma, Nuklir, Railgun.
• Komponen Pendukung & Struktur:
	• Pertahanan & Struktur: Rangka (Frame), Armor/Hull, Perisai (Shield).
	• Daya & Propulsi: Reaktor, Panel Surya, Pendorong (Thruster).
	• Deteksi & Komunikasi: Radar, Penguat Radar (Radar Booster).
	• Operasional Armada: Hanggar, Pabrik Drone, Peluncur Drone.

5. Simulasi Kerusakan Skala Piksel (Pixel-Level Destruction)

• Sistem kerusakan dihitung secara presisi hingga ke level piksel individu (1 px = 1 meter).
• Simulasi Termal: Piksel yang menerima paparan energi atau tumbukan tinggi akan mengalami peningkatan suhu, ditunjukkan secara visual melalui perubahan warna menjadi panas membara hingga akhirnya menguap (vaporize) dan menghilang dari struktur kapal.


