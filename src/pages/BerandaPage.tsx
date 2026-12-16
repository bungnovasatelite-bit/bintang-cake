import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  ShieldCheck,
  Flame,
  Truck,
  Sparkles,
  MessageCircle,
  Cake,
  Cookie,
  Coffee,
  Gift,
  Palette,
  Star,
  MessageSquareQuote,
  PlusCircle,
  X,
  Send,
  Heart,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useCMS } from '../context/CMSContext';
import { ProductCard } from '../components/common/ProductCard';
import { HeroCarousel } from '../components/home/HeroCarousel';

const MY_REVIEWS_KEY = 'bintang_my_review_ids';

export const BerandaPage: React.FC = () => {
  const { setActiveTab, setSelectedCategory } = useNavigation();
  const { products, storeConfig, addCustomerReview, deleteCustomerReview, isAdminLoggedIn } = useCMS();

  // State untuk Form Ulasan Pelanggan
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerProduct, setReviewerProduct] = useState('');
  const [reviewerRating, setReviewerRating] = useState(5);
  const [reviewerComment, setReviewerComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [myReviewIds, setMyReviewIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(MY_REVIEWS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const bestSellers = products.filter((p) => p.badge === 'BEST SELLER').slice(0, 4);

  const categories = [
    { id: 'cake', label: 'Cake', icon: Cake },
    { id: 'cookies', label: 'Cookies', icon: Cookie },
    { id: 'brownies', label: 'Brownies', icon: Coffee },
    { id: 'hampers', label: 'Hampers', icon: Gift },
    { id: 'lidah-kucing', label: 'Lidah Kucing', icon: Sparkles },
    { id: 'custom', label: 'Custom', icon: Palette },
  ];

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewerName.trim()) {
      setReviewError('Silakan masukkan nama Anda terlebih dahulu.');
      return;
    }
    if (!reviewerComment.trim()) {
      setReviewError('Silakan tulis pesan atau ulasan Anda terlebih dahulu.');
      return;
    }

    setReviewError(null);
    setIsSubmittingReview(true);
    try {
      const created = await addCustomerReview({
        name: reviewerName.trim(),
        comment: reviewerComment.trim(),
        rating: reviewerRating,
        favoriteProduct: reviewerProduct.trim() || undefined,
      });

      const nextMine = [created.id, ...myReviewIds];
      setMyReviewIds(nextMine);
      try {
        localStorage.setItem(MY_REVIEWS_KEY, JSON.stringify(nextMine));
      } catch {
        // Ignore storage errors
      }

      setIsReviewModalOpen(false);
      setReviewerName('');
      setReviewerProduct('');
      setReviewerComment('');
      setReviewerRating(5);
      setReviewNotice('Terima kasih! Pesan Anda berhasil ditambahkan.');
      setTimeout(() => setReviewNotice(null), 3500);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (id: string) => {
    await deleteCustomerReview(id);
    setConfirmDeleteId(null);
    const nextMine = myReviewIds.filter((item) => item !== id);
    setMyReviewIds(nextMine);
    try {
      localStorage.setItem(MY_REVIEWS_KEY, JSON.stringify(nextMine));
    } catch {
      // Ignore storage errors
    }
    setReviewNotice('Pesan ulasan berhasil dihapus.');
    setTimeout(() => setReviewNotice(null), 3000);
  };

  const reviews = storeConfig.customerReviews || [];

  return (
    <div className="space-y-6 pb-6">
      {/* 1. Hero Carousel (5 Gambar Berganti Otomatis) */}
      <HeroCarousel />

      {/* 2. Kategori Pilihan (Termasuk Lidah Kucing) */}
      <section className="px-1">
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <h3 className="font-serif font-bold text-base sm:text-lg text-[#3D2314]">
              Kategori Pilihan
            </h3>
            <p className="text-[11px] text-[#8C7A6B]">Pilih suguhan manis favorit Anda</p>
          </div>
          <button
            onClick={() => setActiveTab('produk')}
            className="text-xs font-semibold text-[#8B5E3C] hover:text-[#5C381E] flex items-center gap-0.5 transition-colors cursor-pointer"
          >
            Lihat Semua &rsaquo;
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-2.5">
          {categories.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setActiveTab('produk');
                }}
                className="flex flex-col items-center p-2.5 rounded-2xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm hover:shadow-md hover:border-[#D4A373] active:scale-95 transition-all group cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FAF5EE] text-[#4A2810] flex items-center justify-center group-hover:bg-[#4A2810] group-hover:text-[#FFFDFB] transition-colors">
                  <Icon className="w-5 h-5 stroke-[2]" />
                </div>
                <span className="text-[11px] font-semibold text-[#5A4535] mt-1.5 text-center leading-tight">
                  {cat.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Promo Flash Sale Banner (Dapat Diaktifkan / Diedit dari CMS) */}
      {storeConfig.isPromoActive !== false && (
        <section className="px-1">
          <div className="rounded-3xl p-4 bg-gradient-to-r from-[#FDECE8] via-[#FAF0EB] to-[#FCEEE9] border border-[#F5C7B9] flex flex-col justify-between relative overflow-hidden shadow-sm">
            <div className="relative z-10">
              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#A2442C] bg-[#FCD7CD] px-2.5 py-0.5 rounded-full mb-2 uppercase tracking-wide">
                <span>{storeConfig.promoTag}</span>
              </div>
              <h4 className="font-serif font-bold text-base text-[#3D2314]">
                {storeConfig.promoTitle}
              </h4>
              <p className="text-xs text-[#7A5844] mt-1 leading-snug">
                {storeConfig.promoSubtitle}
              </p>
            </div>

            <div className="mt-3 relative z-10 flex items-center justify-between">
              <button
                onClick={() => setActiveTab('produk')}
                className="px-3.5 py-1.5 rounded-xl bg-[#4A2810] text-white text-xs font-semibold hover:bg-[#341A08] active:scale-95 transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                Klaim Promo
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-medium text-[#8C7A6B]">
                *S&amp;K berlaku
              </span>
            </div>

            {/* Decorative background shape */}
            <div className="absolute -bottom-6 -right-6 w-28 h-28 rounded-full bg-[#F5C7B9]/30 pointer-events-none" />
          </div>
        </section>
      )}

      {/* 4. Produk Best Seller */}
      <section className="px-1">
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <h3 className="font-serif font-bold text-base sm:text-lg text-[#3D2314]">
              Produk Best Seller
            </h3>
            <p className="text-[11px] text-[#8C7A6B]">Favorit pelanggan Bintang Cake</p>
          </div>
          <button
            onClick={() => setActiveTab('produk')}
            className="text-xs font-semibold text-[#8B5E3C] hover:text-[#5C381E] flex items-center gap-0.5 cursor-pointer"
          >
            Semua &rsaquo;
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {bestSellers.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 5. Mengapa Memilih Kami? */}
      <section className="px-1 py-2">
        <div className="text-center mb-4">
          <h3 className="font-serif font-bold text-base sm:text-lg text-[#3D2314]">
            Mengapa Memilih Kami?
          </h3>
          <p className="text-[11px] text-[#8C7A6B]">
            Komitmen kualitas rasa dan kesegaran terbaik
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm">
            <div className="w-9 h-9 rounded-xl bg-[#F4E9DC] text-[#4A2810] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#8B5E3C]" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#3D2314]">
                100% Bahan Premium &amp; Halal
              </h4>
              <p className="text-[11px] text-[#7A6657] mt-0.5 leading-snug">
                Menggunakan mentega murni Wijsman, cokelat couverture Belgia, dan keju Edam kualitas terbaik.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm">
            <div className="w-9 h-9 rounded-xl bg-[#F4E9DC] text-[#4A2810] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5 text-[#A2442C]" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#3D2314]">
                Freshly Baked Daily
              </h4>
              <p className="text-[11px] text-[#7A6657] mt-0.5 leading-snug">
                Semua pesanan dipanggang segar setiap subuh tanpa bahan pengawet buatan.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm">
            <div className="w-9 h-9 rounded-xl bg-[#F4E9DC] text-[#4A2810] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-[#3E6B48]" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#3D2314]">
                Pengiriman Aman &amp; Cepat
              </h4>
              <p className="text-[11px] text-[#7A6657] mt-0.5 leading-snug">
                Kemasan toples mika ulir kokoh dan box pengaman khusus untuk keutuhan kue sampai tujuan.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Cerita Pelanggan (Buka untuk semua pelanggan meninggalkan pesan, tulisan demo dihilangkan) */}
      <section className="px-1">
        <div className="p-4 rounded-3xl bg-[#F7EFE6] border border-[#E8DACB] shadow-sm space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquareQuote className="w-4 h-4 text-[#8B5E3C]" />
              <div>
                <h3 className="font-serif font-bold text-sm text-[#3D2314]">
                  Cerita Pelanggan
                </h3>
                <p className="text-[10px] text-[#8C7A6B]">
                  Pesan &amp; pengalaman manis penikmat Bintang Cake
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setReviewError(null);
                setIsReviewModalOpen(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[#4A2810] hover:bg-[#341A08] text-white text-[10.5px] font-bold flex items-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Tulis Pesan</span>
            </button>
          </div>

          {reviewNotice && (
            <div className="p-2.5 rounded-xl bg-[#E3EFE3] border border-[#C5DEC5] text-[#2C6E49] text-[11px] font-semibold flex items-center gap-1.5 animate-fade-in">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{reviewNotice}</span>
            </div>
          )}

          {/* Review List */}
          {reviews.length > 0 ? (
            <div className="space-y-2.5">
              {reviews.map((rev) => {
                const initials = (rev.name || 'P')
                  .trim()
                  .split(/\s+/)
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase() || 'P';
                const canDelete = isAdminLoggedIn || myReviewIds.includes(rev.id);
                const isConfirming = confirmDeleteId === rev.id;

                return (
                  <div
                    key={rev.id}
                    className="p-3 rounded-2xl bg-white border border-[#E8DACB] space-y-1.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3 h-3 ${
                              i < rev.rating
                                ? 'text-[#E6A117] fill-[#E6A117]'
                                : 'text-gray-300'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[9.5px] text-[#8C7A6B]">{rev.date}</span>
                    </div>

                    <p className="text-xs text-[#5C4534] italic leading-relaxed">
                      &ldquo;{rev.comment}&rdquo;
                    </p>

                    <div className="flex items-center justify-between pt-1 border-t border-[#F5EFE6] gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-[#4A2810] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-[#3D2314] leading-none truncate">
                            {rev.name}
                          </p>
                          {rev.favoriteProduct && (
                            <p className="text-[9.5px] text-[#8B6244] mt-0.5 truncate">
                              {rev.favoriteProduct}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canDelete ? (
                          isConfirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteReview(rev.id)}
                                className="px-2 py-0.5 rounded-lg bg-[#A03D2A] text-white text-[10px] font-bold hover:bg-[#843020] cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-0.5 rounded-lg bg-[#F5EFE6] text-[#5C4534] text-[10px] font-semibold hover:bg-[#E8DACB] cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rev.id)}
                              className="p-1 rounded-lg text-[#8C7A6B] hover:text-[#A03D2A] hover:bg-[#FDECE8] transition-colors cursor-pointer"
                              title="Hapus pesan"
                              aria-label={`Hapus pesan dari ${rev.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        ) : (
                          <Heart className="w-3.5 h-3.5 text-[#A2442C] fill-[#A2442C]/20" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white/80 border border-dashed border-[#D8C5B0] text-center space-y-2">
              <p className="text-xs text-[#6B5749]">
                Belum ada pesan atau cerita pelanggan. Jadilah yang pertama membagikan pengalaman Anda!
              </p>
              <button
                type="button"
                onClick={() => {
                  setReviewError(null);
                  setIsReviewModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF5EE] border border-[#E8DACB] text-[11px] font-bold text-[#4A2810] hover:bg-[#F3E8DA] cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Tulis Pesan Pertama</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Modal / Form Tulis Pesan & Ulasan Pelanggan (Portal agar selalu di tengah layar & di atas BottomNav) */}
      {isReviewModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setIsReviewModalOpen(false)}
          className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FAF5EE] rounded-3xl border border-[#E8DACB] shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-[#E8DACB] pb-2.5">
              <div className="flex items-center gap-2">
                <MessageSquareQuote className="w-4 h-4 text-[#8B5E3C]" />
                <h4 className="font-serif font-bold text-sm text-[#3D2314]">
                  Tinggalkan Pesan &amp; Ulasan
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsReviewModalOpen(false)}
                className="p-1 rounded-full text-[#8C7A6B] hover:text-[#3D2314] cursor-pointer"
                aria-label="Tutup form ulasan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} noValidate className="space-y-3">
              {reviewError && (
                <div className="p-2.5 rounded-xl bg-[#FDECE8] border border-[#F5C7B9] text-[#A03D2A] text-[11px] font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{reviewError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#4A2810] mb-1">
                  Nama Anda *
                </label>
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => {
                    setReviewerName(e.target.value);
                    if (reviewError) setReviewError(null);
                  }}
                  placeholder="Contoh: Ibu Rina / Bpk. Rudi"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DACB] text-xs font-medium text-[#3D2314] focus:outline-none focus:border-[#4A2810]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#4A2810] mb-1">
                  Produk Favorit (Opsional)
                </label>
                <input
                  type="text"
                  value={reviewerProduct}
                  onChange={(e) => setReviewerProduct(e.target.value)}
                  placeholder="Contoh: Lidah Kucing Wijsman / Nastar"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DACB] text-xs font-medium text-[#3D2314] focus:outline-none focus:border-[#4A2810]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#4A2810] mb-1">
                  Rating Bintang
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewerRating(star)}
                      className="p-1 cursor-pointer transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= reviewerRating
                            ? 'text-[#E6A117] fill-[#E6A117]'
                            : 'text-gray-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-[#4A2810] ml-1">
                    {reviewerRating}.0
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#4A2810] mb-1">
                  Pesan atau Ulasan Rasa *
                </label>
                <textarea
                  rows={3}
                  value={reviewerComment}
                  onChange={(e) => {
                    setReviewerComment(e.target.value);
                    if (reviewError) setReviewError(null);
                  }}
                  placeholder="Bagikan pengalaman rasa, aroma mentega Wijsman, atau kesan pesan Anda..."
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DACB] text-xs text-[#3D2314] focus:outline-none focus:border-[#4A2810] resize-none"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsReviewModalOpen(false)}
                  className="flex-1 py-2 rounded-xl bg-white border border-[#E8DACB] text-xs font-semibold text-[#8C7A6B] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="flex-1 py-2 rounded-xl bg-[#4A2810] hover:bg-[#341A08] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingReview ? 'Mengirim...' : 'Kirim Ulasan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 7. Consultation Call to Action */}
      <section className="px-1">
        <div className="p-4 rounded-3xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#4A2810] text-[#FAF5EE] flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#3D2314]">
                Butuh Konsultasi Kue?
              </h4>
              <p className="text-[10.5px] text-[#7A6657] leading-snug">
                Admin siap membantu pesanan kustom &amp; hampers
              </p>
            </div>
          </div>

          <button
            onClick={() => setActiveTab('profil')}
            className="px-3 py-2 rounded-xl bg-[#4A2810] text-[#FAF5EE] text-xs font-bold hover:bg-[#341A08] active:scale-95 transition-all shrink-0 flex items-center gap-1 cursor-pointer"
          >
            Chat
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};
