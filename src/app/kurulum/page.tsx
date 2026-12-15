import { CallbackUrl } from "@/components/copy-button";
import { secretChecklist } from "@/lib/ads/secrets";
import { MCC_DISPLAY, MCC_LABEL } from "@/lib/ads/secrets";
import { currentViewer } from "@/lib/viewer";

function Row({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="rp-check">
      <span>{label}</span>
      <span className={`rp-pill ${ok ? "is-good" : "is-bad"}`}>{ok ? "Kayıtlı" : "Henüz yok"}</span>
    </div>
  );
}

export default async function SetupPage() {
  const viewer = await currentViewer();
  if (!viewer) return null;
  const secrets = secretChecklist();
  return (
    <>
      <h1>Kurulum</h1>
      <p className="rp-lead">
        Panel şu an örnek veriyle çalışır. Kendi reklamlarını görmek için iki bağlantı kurarsın: Meta ve Google.
        Bunu bir kez yaparsın. Aşağıdaki adımlar sade dille.
      </p>
      <div className="rp-steps">
        <section className="rp-step">
          <h2>1. Meta: Facebook ve Instagram</h2>
          <p>Bu bağlantı, Facebook ve Instagram reklam hesaplarını panele getirir.</p>
          <ol>
            <li>Reklamları yöneten Facebook hesabınla developers.facebook.com adresine gir.</li>
            <li>Uygulama oluştur. Tür olarak İş (Business) seç.</li>
            <li>Uygulamaya bir ad ver. Örneğin Reklam Panosu.</li>
            <li>Ürünlerden Marketing API ekle. Bu, reklamları okuyup yöneten parçadır.</li>
            <li>
              Ayarlarda iki bilgi görürsün: uygulama kimliği ve gizli anahtar. Bunları sırlar ekranına
              META_APP_ID ve META_APP_SECRET adıyla kaydet. Gizli anahtarı kimseyle paylaşma, sohbete yapıştırma.
            </li>
            <li>Facebook giriş ayarına şu adresi ekle. Meta, dönüşte seni yine panele getirsin diye buna bakar.</li>
          </ol>
          <CallbackUrl path="/api/oauth/meta/callback" label="Meta dönüş adresi" />
          <ul>
            <li>İzinler: ads_read reklamları okur, ads_management duraklatma ve bütçe gibi işleri yapar, business_management müşteri hesaplarını listeler.</li>
            <li>Kendi hesabını denemek için, uygulama geliştirme modundayken ve sen yöneticisiysen çoğu zaman yeter.</li>
            <li>Müşterilerinin hesaplarını yönetmek için Meta inceleme (App Review) isteyebilir. İşletme doğrulaması (Business Verification) da gerekebilir. Bu onay birkaç gün sürebilir. Onay gelmeden müşteri hesapları görünmeyebilir.</li>
            <li>İnceleme sırasında Meta sayfa izni de isteyebilir. Ekranda ne çıkarsa onu işaretle. Reklam izinleri şart.</li>
            <li>Meta’nın sitesi İngilizce olabilir. Business, Marketing API, App Review ve Business Verification orada göreceğin adlar.</li>
          </ul>
        </section>
        <section className="rp-step">
          <h2>2. Google Ads geliştirici jetonu</h2>
          <p>
            Bu jeton, Google reklamlarını okumamıza izin verir. Yönetici hesabın {MCC_LABEL}, numarası {MCC_DISPLAY}.
            Alt hesaplar bu yönetici hesabın altından okunur.
          </p>
          <ol>
            <li>Google Ads’te bu yönetici hesaba gir.</li>
            <li>Araçlar, sonra Kurulum, sonra API Merkezi. Oradan geliştirici jetonu için başvur.</li>
            <li>İlk başvuru genelde temel erişimdir (Basic access). Google’ın onayı birkaç gün, bazen birkaç hafta sürebilir. Onay gelene kadar Google tarafı örnek veride kalır.</li>
            <li>Jetonu GOOGLE_ADS_DEVELOPER_TOKEN adıyla sırlara kaydet. Sohbete yazma.</li>
          </ol>
        </section>
        <section className="rp-step">
          <h2>3. Google Cloud girişi</h2>
          <p>Bu, “Google ile bağlan” düğmesinin çalışması için. Google’ın sitesi İngilizce olabilir.</p>
          <ol>
            <li>console.cloud.google.com adresinde bir proje aç. Google Ads API’yi aç.</li>
            <li>İzin ekranını doldur. Dış kullanıcı seçersen test kullanıcısı olarak kendi Gmail adresini ekle.</li>
            <li>Kimlik bilgisi oluştur. Türü web uygulaması olsun. Şu dönüş adresini ekle.</li>
          </ol>
          <CallbackUrl path="/api/oauth/google/callback" label="Google dönüş adresi" />
          <p>İstemci kimliğini GOOGLE_OAUTH_CLIENT_ID, istemci sırrını GOOGLE_OAUTH_CLIENT_SECRET olarak kaydet.</p>
        </section>
        <section className="rp-step">
          <h2>4. Sırları nereye yazacaksın</h2>
          <p>
            Değerleri bu sayfaya veya sohbete yazma. Aşağıdaki sırlar ekranını aç.
            Beş ismi aynen, harfi harfine kullan:
          </p>
          <ul>
            <li>META_APP_ID — Meta uygulama kimliği</li>
            <li>META_APP_SECRET — Meta gizli anahtarı</li>
            <li>GOOGLE_ADS_DEVELOPER_TOKEN — Google geliştirici jetonu</li>
            <li>GOOGLE_OAUTH_CLIENT_ID — Google istemci kimliği</li>
            <li>GOOGLE_OAUTH_CLIENT_SECRET — Google istemci sırrı</li>
          </ul>
          <p>
            <a href="https://cursor.com/t/91431908/dashboard/apps/security/secrets">Sırlar ekranını aç</a>
          </p>
          <Row ok={secrets.metaAppId} label="Meta uygulama kimliği" />
          <Row ok={secrets.metaAppSecret} label="Meta gizli anahtarı" />
          <Row ok={secrets.googleDeveloperToken} label="Google geliştirici jetonu" />
          <Row ok={secrets.googleClientId} label="Google istemci kimliği" />
          <Row ok={secrets.googleClientSecret} label="Google istemci sırrı" />
          <p>Hepsi kayıtlı olunca Hesaplar sayfasındaki bağla düğmeleri seni Facebook ve Google ekranına götürür.</p>
        </section>
        <section className="rp-step">
          <h2>5. Güvenlik</h2>
          <p>Hiçbir duraklatma, başlatma veya bütçe değişikliği, onay penceresinde «Evet, uygula» demeden reklamlara gitmez.</p>
          <p>Her işlem Geçmiş sayfasında kalır: kim, ne, ne zaman, önceki değer, sonraki değer.</p>
          <p>Bağlantı anahtarları yalnızca sunucuda durur. Ekranda görünmez.</p>
        </section>
      </div>
    </>
  );
}
