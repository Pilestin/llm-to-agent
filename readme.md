# llm-to-agent

Bu repo, LLM'lerin farklı araçlarla nasıl etkileşim kurduğunu öğrenmek için oluşturduğum bir çalışma alanı. Özellikle Ollama, LangChain, LangGraph ve LangSmith ile bir dil modelini adım adım **çalışan bir agent'a** dönüştürmeyi hedefliyorum.

Üç parçası var:

| Klasör | Ne var |
|---|---|
| `site/` | **Agent Atölyesi**: etkileşimli öğrenme sitesi (12 modül, animasyonlar, 3B embedding uzayı, simülatörler, quizler) |
| `dersler/` | 14 çalıştırılabilir Python dersi. Framework'süz LLM çağrısından multi-agent ve LangSmith'e kadar |
| `proje/filo_asistani/` | **Filo Pilot**: elektrikli filo operasyon agent'ı. Derslerdeki her şeyin birleştiği proje |

## Kurulum

```powershell
.\myenv\Scripts\Activate.ps1          # ya da: python -m venv myenv; pip install -r requirements.txt
Copy-Item .env.example .env           # modeli ve LangSmith'i buradan ayarla
ollama list                           # qwen3:8b kurulu olmalı
ollama pull nomic-embed-text          # (opsiyonel) Ders 11 için gerçek embedding modeli
```

Varsayılan model `qwen3:8b`. Testlerde Türkçe tool calling'i güvenilir yaptı. `ministral-3:3b` ise tool çağırmadı.

2. Ollama'yı kurun ve yapılandırın. (https://ollama.com/docs/installation)

3. LangChain ve LangGraph hakkında bilgi edinmek için resmi dokümantasyonlarına göz atabilirsiniz:
   - LangChain: https://langchain.com/docs/
   - LangGraph: https://langgraph.com/docs/
   

- Aşağıdaki dosyalar, bu repo içerisinde bulunan örnek kodları ve açıklamalarını içermektedir:

```powershell
python -m http.server 8765 --directory site     # sonra http://localhost:8765
```

| File | Description | 
|------|-------------|
| 1_langchain.py | Ana LangChain ajanı kodu |
| 2_ollama.py | Ollama ile entegrasyon örneği |
| 3_langgraph.py | LangGraph kullanarak ajan oluşturma |
| 4.1_route-optimizer.py | Rota optimizasyonu yapan bir script |
| 4.2_route-optimizer-agent.py | Verilen bir rota örneğinin distance'ını hesaplayan ajan (function call yapan) |
| 4.3_route-optimizer-agent.py | Rota optimizasyonu yapan bir ajan, optimum rotayı verir | 


Daha önce hiç rotalama ile uğraştıysanız bu problemin bir sıralama problemi olduğunu görmüşsünüzdür. Yani elimizde bir rota sırası var, bu sırayı değiştirerek en kısa mesafeli olacak şekilde optimize etmek istiyoruz. 

Bunun için basit bir örnek üzerinden gidelim. Diyelim ki elimizde 4 nokta var: A, B, C ve D. Bu noktalar arasındaki mesafeler biliniyor olsun ve biz bu noktaların hepsine uğramalıyız (teslimat problemi veya klasik TSP). Örneğin şu sırada/rotada ['A', 'B', 'C', 'D'] ziyaretleri yapsak sonuç ne olurdu?. Biz bu rotayı optimize etmek istiyoruz, yani en kısa mesafeli rotayı bulmak istiyoruz.

Bunun için [4.1_routing.py](learning/4.1_routing.py) koduna bakabilirsiniz. Basit bir şekilde başlangıçta verilen rota sırasını hesaplayan (matrisden mesafeleri okuyup toplayan) ve daha sonra bu sırayı noktaların yerlerini değiştirerek optimize etmeye çalışan bir fonksiyon var. Burada iki önemli fonksiyon var: 
1. `calculate_distance` 
2. `optimize_route`. 


`calculate_distance` fonksiyonu verilen bir rota sırasının toplam mesafesini hesaplıyor. Aslında matris(veya tablo) içerisinden pointler arasındaki mesafeleri okuyup topluyor. `optimize_route` fonksiyonu ise verilen bir rota sırasını optimize etmeye çalışıyor. Bu işlem için basit bir algoritma kullanıyor, yani noktaların yerlerini değiştirerek daha kısa bir rota bulmaya çalışıyor. Bunu belirli bir iterasyon sayısı kadar yapıyor ve her iterasyonda sonuca bakarak en iyisini yakalamaya çalışıyor. (Aslında çok ilkel ama bu örnek için yeterli).

Şimdi asıl soru geliyor: 

- Bu optimizasyon fonksiyonlarını bir AI AGENT'a vererek kullandırtabilir miyiz? Yani kullanıcı text olarak direktifi verdiğinde, bu fonksiyonları kullanarak sonucu söylesin.

- CEVAP: Evet, LangChain / LangGraph framework ve OLLAMA gibi araçları kullanarak bu fonksiyonları bir AI AGENT'a entegre edebiliriz.



Öncelikle [4.2_route-calculater-agent.py](learning/4.2_route-calculater-agent.py) kodunu inceleyebilirsiniz. Burada verilen bir rotanın toplam mesafesini hesaplayan bir ajan var. Yani `calculate_distance` fonksiyonunu kullanabiliyor. 

Daha sonra [4.3_route-optimizer-agent.py](learning/4.3_route-optimizer-agent.py) koduna bakabilirsiniz. Burada ise `optimize_route` fonksiyonunu da kullanarak rota optimizasyonu yapan bir ajan var. Yani kullanıcı text olarak bir başlangıç rotası verdiğinde, bu ajan bu rotayı optimize ediyor ve en iyi rotayı ve mesafeyi söylüyor.









ÖRnek:
```python
(myenv) ➜  llm-to-agent git:(master) ✗ python3 4.3_route-optimizer-agent.py 
Rota optimizer chati basladi. Cikmak icin 'q' yaz.
Sen: merhaba
Ajan: Merhaba! Nasıl yardımcı olabilirim?
Sen: rota optimize eder misin, başlangıç rotan ['A', 'B', 'C', 'D']
Ajan: En iyi rotam: ['C', 'D', 'A', 'B']  
En iyi mesafemiz: 60 km  
```


Bu en iyi rotayı tekrar doğrulmak için, başlangıç rotanız olan ['A', 'B', 'C', 'D'] ile aynı obje üzerinde tekrardan bir deneme yaptım. 

```python
Sen: peki ['A', 'B', 'C', 'D'] bu rotanın mesafesini verir misin
Ajan: It appears that you've provided a list of route distances for traveling from point A (let's call it "A") to point D (let's call it "D"), via points B and C, in different orders. Each entry shows the distance for one possible order of visiting these three points.

Here are the distances:

1. A → B → C → D: 75 units
2. B → A → C → D: 85 units
3. C → A → B → D: 60 units
4. D → A → B → C: 65 units

This pattern continues with different combinations of these points, each time changing the order in which they are visited.

If you need any specific information or analysis from this list (like finding the shortest path, longest path, average distance, etc.), please let me know!
Sen: 
```
İnternet bağlantısı yalnızca fontlar ve three.js (3B sahneler) için gerekir. Bağlantı yoksa site yine çalışır, sadece 3B sahneler yerine bir uyarı görünür.

## Dersler

Her dersi repo kökünden çalıştır: `python dersler/05_agent_dongusu_sifirdan.py`

| # | Ders | Konu |
|---|---|---|
| 00 | `00_llm_nedir.py` | Framework yok: ham Ollama HTTP isteği, token, temperature, hafızasızlık |
| 01 | `01_chat_model.py` | ChatModel arayüzü: invoke / stream / batch, mesaj tipleri |
| 02 | `02_prompt_ve_lcel.py` | ChatPromptTemplate, `\|` zincirleri, RunnableParallel, RunnableLambda |
| 03 | `03_structured_output.py` | Pydantic ile yapısal çıktı, router, json_schema ve function_calling |
| 04 | `04_tools.py` | `@tool`, bind_tools, tool_calls, ToolMessage. Döngünün tek turu, elle |
| 05 | `05_agent_dongusu_sifirdan.py` | **ReAct agent'ı 30 satırda sıfırdan** |
| 06 | `06_langgraph_temelleri.py` | LLM'siz LangGraph: State, Node, Edge, reducer, döngü |
| 07 | `07_langgraph_react.py` | ReAct grafiğini elle kurmak: ToolNode, tools_condition, streaming |
| 08 | `08_hafiza_checkpoint.py` | Checkpointer, thread_id, get_state_history, fork, update_state |
| 09 | `09_human_in_the_loop.py` | `interrupt()` ve `Command(resume=...)`: onay, düzenleme, ret |
| 10 | `10_create_agent_middleware.py` | `create_agent` ve middleware (HITL, limit, kendi kancaların) |
| 11 | `11_rag.py` | Embedding, vektör arama, klasik RAG ve agentic RAG |
| 12 | `12_multi_agent.py` | Supervisor deseni: uzman alt agent'lar, `Command(goto)` |
| 13 | `13_langsmith.py` | Trace ağacı, `@traceable`, değerlendirme (anahtarsız yerel mod dahil) |

`ortak.py` model seçimini tek yerde toplar (`init_chat_model`). Ayrıca Türkçe güvenli `tr_kucuk()` fonksiyonunu ve yedek embedding'i içerir.

### Yolda öğrenilen dersler (gerçek hatalar)

- **Türkçe İ tuzağı:** `"İstanbul".lower()` sonucu `"i̇stanbul"` oluyor (birleşik nokta). Ders 12'de rota uzmanı bu yüzden hiçbir mesafeyi bulamadı. Çözüm: `tr_kucuk()`.
- **Sohbet modeli embedding üretmez:** Ollama qwen3:8b ile embedding isteğini reddetti. Ayrı bir model (`nomic-embed-text`) gerekiyor.
- **Küçük modeller aritmetiği atlar:** Ders 05'te model bataryanın tamamını şarj süresine verdi. `enerji_farki` aracını eklemek sorunu çözdü.
- **Router için uzman tanımları şart:** Açıklamasız router teslimat sorusunu müşteri hizmetlerine gönderdi.

## Filo Pilot

```powershell
python proje/filo_asistani/testler.py       # 11 test, LLM'siz, ~2 sn
python proje/filo_asistani/cli.py --demo    # hazır senaryo
python proje/filo_asistani/cli.py           # sohbet (/yeni /durum /graf /cik)
```

LangGraph Studio için: `pip install "langgraph-cli[inmem]"`, ardından `proje/filo_asistani` içinde `langgraph dev`.

## Eski denemeler

`1_chatollama.py`, `1_langgraph.py`, `2_tool_call.py` ilk denemelerim. `1_langgraph.py` içindeki model adı `qwen2.5-3b` kurulu değil. Çalıştırmak için `qwen3:8b` yap.
