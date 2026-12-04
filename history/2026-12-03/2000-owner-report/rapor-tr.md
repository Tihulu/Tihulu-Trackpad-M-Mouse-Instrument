# 3 Aralık 2026 · Berlin 20.00 kapanış raporu

4 Aralık’ta #172 teslim kayıtları ve GitHub Actions üzerinden geriye dönük doğrulandı. Saatler Berlin yerel saatidir.

| Teslim anı | Müzisyenin kurabileceği Mac Preview | Doğrulanan işler |
|---|---|---|
| 03.00 | [#519 DMG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47001779750/artifacts/15668574604), `43cc0feb297ddb798b1cbe9cc29118bb3e9cd329`. Yedek [#517](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/46996445995/artifacts/15667884885). | Ürün ve doküman/arama testleri toplam 6/6 başarılı. iPhone/iPad simülatörü ve Android kontrolleri geçti. |
| 20.00 | [#539 DMG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47163792777/artifacts/15755902582), `39d8d4b26ba3197eed551dc5ee668fec66afba1d`. Yedek [#537](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47137900583/artifacts/15745511703). | 4/4 zorunlu iş başarılı. İki isteğe bağlı mobil iş atlandı. Teslim sorumlusu iki paketi saat 19.53’te yeniden indirip denetledi. |
| 20.18 | [#543 DMG](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47179395883/artifacts/15765086716) sonraki provalar için doğrulandı. | 20.00 sınırında Mac işi sürüyordu. #540–#543 odak ve kurtarma taslaklarının değişiklikleri, #543 paketi çıktıktan sonra kurulabildi. |

[03.00 teslimi](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363231334) · [#520’nin gece teslim pinini koruyan kaydı](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7363457185) · [20.00 kapanışı](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389087292) · [20.18 teslimi](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389480857).

## #539’da geceye göre çalım farkı

Air Drums’ta kiti üstten düzenleyebilir, parçanın sesini, kanalını ve vuruş şiddetini değiştirebilir, düzeni Kit Code ile telefona aktarabilirsin. Air Stick yeniden vuruşa hazır olduğunda bunu gösterir. Xbox haritasında atanmış işlevleri ilgili kontrollerin yanında görebilirsin. Aynı piyano notasını tutan ayrı kontrollerden biri bırakıldığında diğeri çalmayı sürdürür. Kamera seçiminde, zoom’da ve çalım bölgesinde kesinti sonrası toparlanma iyileşti. Builder son Note Off’u gönderemezse bunu ekranda gösterir ve yeni cihaz eşlemesinden önce aynı çıkışta yeniden deneme sunar. [Paket ve kapsam](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7387091550).

Günün tıkanıklıkları arasında Air Drums testinde Swift’in değiştirilebilir değer denetimi, bir Chromium başlatma zaman aşımı, bırakılmış MIDI girişlerinin eski durumunun kalması ve odak kaybedince etkin görünmesine rağmen çalışmayan kurtarma düğmesi vardı. #543’te ilk Mac denemesinde pencere açıktı, fakat klavyeyle düğme tetikleme sayısı sıfırdı. Düzeltme yerelde düğmenin 3/3 durum güncellemesini ve 3/3 klavye tetiklemesini geçirdi (%100 ve %100). Yerel Gamepad 32/32, ana ekran 64/64, tarayıcı 270/270 ve Swift 1.562/1.562 geçti. Son aşama #543 paketinin Mac’te üretilip doğrulanmasıydı. [Düğme kanıtı](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7388932521) · [Mac koşusu](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/actions/runs/47179395883).

## Kabul ve fiziksel prova

03.00 ve 20.00’de **17/44 doğrulandı (%38,6)** ve **27/44 açık kaldı (%61,4)**. Fark **0,0 yüzde puan**. Bağımsız fiziksel cihaz/DAW/ilk ses kayıtları 0/12, bağımsız UX kapanışları 0/53.

| Deneme | Kanıtın kapsamı |
|---|---|
| Fiziksel MIDI klavye | Sanal CoreMIDI alıcısı ile notalar ve bırakmalar izlendi. Gerçek USB klavye, teker ve pedal birlikte bekliyor. |
| Logic sesi | MIDI olayları ve yönlendirme tanıları var. Bu pakette World akordunun Logic’te duyulduğunu gösteren yeni dinleme kaydı yok. |
| Touch Bar | Otomatik kontrol ve pencere yerleşimi kanıtı var. Fiziksel şeritte gecikme, vibrato, bend ve sustain hareketleri açık. |
| Xbox | Eşlemeler ve Gamepad ekranı otomatik senaryolardan geçti. Gerçek kolla çalım bağımsız olarak bekliyor. |
| Kamera/LiDAR | Kamera akışı ve izin/ayar kaybı yazılımda sınandı. Fiziksel el, ölçülmüş XYZ ve uçtan uca gecikme açık. |

Öncelikli prova, fiziksel klavyede World akordunda üç notayı basılı tutarken Logic’te sustain, pitch wheel, CC1 ve Trackpad Helper’ı birlikte kullanmaktır. Yeniden basma, pedal bırakma ve Stop sırasında duyulan ses, eksik Note Off, arayüz tepkisi ve Touch Input Backlog birlikte izlenir. Saatlik geliştirme açık maddelerle devam eder. [Kapanış ve prova devri](https://github.com/Tihulu/Tihulu-Trackpad-M-Mouse-Instrument/pull/172#issuecomment-7389087292).
