# StudySpot

AGÜ Rektörlük Kütüphanesi için QR tabanlı koltuk rezervasyonu. Next.js 16 (App Router) + Supabase (Postgres, Auth, Realtime, pg_cron).

## Çalıştırma

```bash
pnpm install
pnpm exec supabase start      # Docker'da yerel Supabase (Studio: http://127.0.0.1:54323)
cp .env.example .env.local    # PUBLISHABLE_KEY değerini `supabase status` çıktısından al
pnpm dev                      # http://localhost:3000
```

Şema değişince: `pnpm exec supabase db reset` (migration'ları baştan uygular) ve
`pnpm exec supabase gen types typescript --local > src/lib/database.types.ts`.

Kural testleri (transaction içinde çalışır, geri alır):

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -f supabase/tests/flows.sql
```

## Sayfalar

| Yol | Açıklama |
|---|---|
| `/` | 2D kat planı, canlı doluluk, koltuk paneli (`?seat=RL-21`) |
| `/s/RL-21` | QR etiketinin açtığı mobil koltuk ekranı |
| `/login` | E-posta + şifre ile giriş / kayıt (Supabase Auth) |
| `/me` | Rezervasyon geçmişi (giriş gerekli) |
| `/qr` | Yazdırılabilir QR etiketleri (giriş gerekli) |

## Kurallar (veritabanında, `supabase/migrations`)

- Süre 30–180 dk (15 dk adım); uzatma 15/30/60 dk, şu andan itibaren en fazla 3 saat.
- Kullanıcı başına ve koltuk başına tek aktif rezervasyon (partial unique index).
- Spam önlemi: yalnızca giriş yapmış kullanıcılar masa alabilir; bir masa alındıktan sonra 15 dk boyunca yeni masa alınamaz (erken bırakılsa bile).
- Pilot: yalnızca Masa M-03'ün 21–24 numaralı koltukları aktif (`seats.is_active`); diğerleri planda bağlam olarak çizilir.
- Başkasının koltuğu için bildirim (`report_seat`): **boş görünüyor**, **gürültü**, **diğer** (not ile).
  - İlk “boş” bildirimi → sahibine 30 dk “Buradayım” süresi; yanıt yoksa koltuk boşalır.
  - Süre içinde *farklı* bir kullanıcı da “boş” derse koltuk hemen boşalır.
  - Her iki durumda sahibine 60 dk yeni rezervasyon beklemesi.
  - Gürültü/diğer koltuğu boşaltmaz; sahibine anonim uyarı olarak gösterilir.
  - Bir kullanıcı aynı rezervasyonu aynı türle bir kez bildirebilir.
- Tüm yazmalar `SECURITY DEFINER` RPC'lerle; RLS ile herkes yalnızca kendi rezervasyonlarını görür.
- `seat_status` tablosu Realtime ile yayınlanır; `pg_cron` her dakika süresi dolanları kapatır.
