/* Modül quizleri: q: soru, o: seçenekler, a: doğru indeks, w: açıklama */
window.QUIZ = {
  giris: [
    { q: "create_agent ile oluşturduğun agent'ın türü nedir?", o: ["Bir LCEL RunnableSequence", "Bir LangGraph CompiledStateGraph", "Bir LangSmith Run nesnesi", "Sıradan bir Python sınıfı"], a: 1, w: "create_agent içeride bir LangGraph grafiği kurup derler. Checkpointer, interrupt ve streaming bu yüzden aynen çalışır." },
    { q: "LangSmith'i kullanmak için LangChain kodunda ne değiştirmen gerekir?", o: ["Her çağrıya bir callback eklemek", "Tüm zincirleri yeniden yazmak", "Hiçbir şey. Ortam değişkenleri yeterli", "LangGraph'a geçmek"], a: 2, w: "LANGSMITH_TRACING=true ve LANGSMITH_API_KEY tanımlandığında LangChain ve LangGraph otomatik olarak trace gönderir." },
    { q: "Üç kardeşten hangisi agent'ın döngüsünü, durumunu ve duraklamasını yönetir?", o: ["LangChain", "LangGraph", "LangSmith", "langchain-community"], a: 1, w: "LangGraph çalışma zamanıdır: state, node, edge, checkpoint, interrupt." },
  ],
  llm: [
    { q: "temperature = 0 ne demektir?", o: ["Model daha yaratıcı olur", "Her adımda en olası token seçilir (greedy)", "Model daha kısa cevap verir", "Model araç kullanamaz"], a: 1, w: "T→0'da softmax en büyük logit'e yığılır. Çıktı (pratikte) deterministik olur, bu da tool calling için iyidir." },
    { q: "Bir sohbet modelinin önceki mesajları \"hatırlamasının\" sebebi nedir?", o: ["Model ağırlıklarına yazılması", "Sunucunun oturum tutması", "Geçmişin her istekte yeniden gönderilmesi", "Embedding veritabanı"], a: 2, w: "Model hafızasızdır. Geçmişi her seferinde sen (ya da checkpointer) gönderirsin. Bu yüzden her turda token maliyeti büyür." },
    { q: "Türkçe metin neden İngilizceye göre daha fazla token tutar?", o: ["Türkçe harfler 2 byte olduğu için", "Sondan eklemeli yapı kelimeleri birden çok alt-parçaya böldürdüğü için", "Modeller Türkçe bilmediği için", "Tutmaz, eşittir"], a: 1, w: "\"kamyonlarımızın\" gibi kelimeler kök + ek parçalarına bölünür. Tokenizer sözlüğü genelde İngilizce ağırlıklıdır." },
  ],
  tools: [
    { q: "Model bir tool çağırmaya karar verdiğinde fonksiyonu kim çalıştırır?", o: ["Model kendisi", "Model sağlayıcısının sunucusu", "Senin kodun ya da framework (ör. ToolNode)", "LangSmith"], a: 2, w: "Model sadece isim ve argüman içeren yapılandırılmış bir istek üretir (AIMessage.tool_calls). Çalıştırmak uygulamanın işi." },
    { q: "ToolMessage'daki tool_call_id ne işe yarar?", o: ["Güvenlik imzası", "Sonucun hangi tool çağrısına ait olduğunu eşlemek", "Fiyatlandırma", "Önbellek anahtarı"], a: 1, w: "Özellikle paralel çağrılarda model hangi sonucun hangi isteğe ait olduğunu bu id'den anlar." },
    { q: "Modelin bir aracı doğru zamanda kullanması için en önemli şey nedir?", o: ["Aracın hızlı olması", "Açıklayıcı isim, docstring ve parametre açıklamaları", "Aracın async olması", "Az parametre olması"], a: 1, w: "Model Python kodunu görmez. Sadece şemayı görür. Açıklama, modelin aracı kullanma kılavuzudur." },
  ],
  agent: [
    { q: "Basit bir ReAct agent döngüsü ne zaman biter?", o: ["Araç hata verdiğinde", "Modelin cevabında tool_calls boş olduğunda", "3 adım sonra", "Kullanıcı durdurana kadar bitmez"], a: 1, w: "Döngünün tek kontrolü: ai.tool_calls boş mu? Boşsa content final cevaptır. Ayrıca güvenlik için bir max_adim ya da recursion_limit konur." },
    { q: "Bir araç exception fırlattığında iyi bir agent ne yapmalı?", o: ["Programı durdurmalı", "Hatayı ToolMessage olarak modele vermeli ki model düzeltsin", "Hatayı görmezden gelmeli", "Kullanıcıdan özür dilemeli"], a: 1, w: "Hata da bir gözlemdir. Ders 05'te model sayı yerine ifade gönderdi, hata mesajını okuyup düzeltti." },
    { q: "Agent'ın tur sayısı arttıkça girdi token maliyeti nasıl değişir?", o: ["Sabit kalır", "Doğrusal azalır", "Her turda tüm geçmiş yeniden gönderildiği için hızla artar", "Rastgele değişir"], a: 2, w: "N. turda o ana kadarki tüm mesajlar gönderilir. Toplam maliyet kabaca tur sayısının karesiyle büyür." },
  ],
  langchain: [
    { q: "prompt | llm | StrOutputParser() ifadesinin sonucu nedir?", o: ["Bir string", "Bir RunnableSequence", "Bir AIMessage", "Bir LangGraph grafiği"], a: 1, w: "| işlemi Runnable'ları birleştirip yine bir Runnable (RunnableSequence) üretir. invoke çağırınca string döner." },
    { q: "Geçmiş çok uzayınca eski mesajları otomatik özetleyen middleware hangisi?", o: ["ModelCallLimitMiddleware", "SummarizationMiddleware", "PIIMiddleware", "ToolRetryMiddleware"], a: 1, w: "SummarizationMiddleware trigger=(\"messages\", 40) gibi bir eşikte eski mesajları özetle değiştirir." },
    { q: "İnsan onayı (HumanInTheLoopMiddleware) agent döngüsünün hangi noktasında devreye girer?", o: ["before_agent", "before_model", "after_model: model tool çağrısı istedikten sonra, araç çalışmadan önce", "after_agent"], a: 2, w: "Model riskli bir araç istediğinde, araç çalışmadan araya girip interrupt() ile durur." },
  ],
  langgraph: [
    { q: "Bir düğüm ne döndürmelidir?", o: ["Tüm state'in yeni hali", "Sadece değiştirdiği alanlar", "Bir sonraki düğümün adı", "Hiçbir şey"], a: 1, w: "Düğüm kısmi güncelleme döndürür. LangGraph bunu reducer'larla mevcut state'e birleştirir." },
    { q: "messages alanında add_messages reducer'ı olmasaydı ne olurdu?", o: ["Her düğüm listeyi baştan yazardı, geçmiş kaybolurdu", "Hiçbir şey değişmezdi", "Grafik derlenmezdi", "Mesajlar alfabetik sıralanırdı"], a: 0, w: "Reducer yoksa son yazan kazanır. add_messages yeni mesajları ekler, aynı id'li olanı ise günceller." },
    { q: "Aynı düğümü farklı girdilerle paralel çalıştırmak için hangi API kullanılır?", o: ["Command(goto)", "Send", "interrupt", "RunnableParallel"], a: 1, w: "Koşullu kenar fonksiyonu [Send(\"dugum\", girdi), …] döndürür. Hepsi aynı süper-adımda çalışır." },
  ],
  hafiza: [
    { q: "interrupt() kullanmak için zorunlu olan nedir?", o: ["LangSmith", "Bir checkpointer", "Async kod", "Bir Store"], a: 1, w: "Durmuş grafiği hatırlamak ve Command(resume=…) ile devam ettirmek için state'in kaydedilmesi gerekir." },
    { q: "Command(resume=...) ile devam edildiğinde interrupt() içeren düğüm ne yapar?", o: ["Kaldığı satırdan devam eder", "Baştan çalışır. interrupt() bu sefer resume değerini döndürür", "Atlanır", "Hata verir"], a: 1, w: "Düğüm yeniden çalışır. Bu yüzden interrupt'tan önceki yan etkiler idempotent olmalı." },
    { q: "Kullanıcının \"MCS önerme\" tercihini yeni konuşmalarda da hatırlamak için ne kullanılır?", o: ["Aynı thread_id", "Store (uzun süreli hafıza)", "Daha uzun context window", "Checkpoint geçmişi"], a: 1, w: "Checkpointer thread bazlıdır. Thread'ler arası bilgi Store'a yazılır. Filo Pilot'ta tercih_kaydet ve dynamic_prompt bunu yapar." },
  ],
  rag: [
    { q: "Embedding'lerde iki metnin benzerliği genelde nasıl ölçülür?", o: ["Ortak kelime sayısı", "Kosinüs benzerliği", "Karakter uzunluğu farkı", "Levenshtein mesafesi"], a: 1, w: "Vektörler arasındaki açının kosinüsü. Anlamca yakın metinler aynı yöne bakar." },
    { q: "Agentic RAG'i klasik RAG'den ayıran nedir?", o: ["Daha büyük vektör veritabanı", "Aramanın bir araç olması ve ne zaman/ne aranacağına agent'ın karar vermesi", "Embedding kullanmaması", "Sadece PDF desteklemesi"], a: 1, w: "Agent gerekirse hiç aramaz, gerekirse farklı sorgularla birkaç kez arar ve sonucu diğer araçlarla birleştirir." },
    { q: "Ollama'da qwen3:8b ile embedding almaya çalışınca ne oldu?", o: ["Mükemmel çalıştı", "Model embedding desteklemediği için hata verdi. Ayrı bir embedding modeli (nomic-embed-text) gerekir", "Çok yavaştı ama çalıştı", "Ollama çöktü"], a: 1, w: "Sohbet modelleri ile embedding modelleri farklıdır. Ders 11 bu durumda yedek YerelEmbedding'e düşüyor." },
  ],
  multi: [
    { q: "Multi-agent sisteme ne zaman geçmelisin?", o: ["Her projede baştan", "Tek agent çok fazla araç ya da farklı alt görev yüzünden bocaladığında", "Model küçük olduğunda", "Hiçbir zaman"], a: 1, w: "Multi-agent maliyeti ve karmaşıklığı katlar. Önce tek agent'ı dene ve ölç." },
    { q: "Supervisor deseninde uzmanın iç tool mesajlarını ana state'e taşımamanın faydası nedir?", o: ["Güvenlik", "Context'in şişmemesi ve supervisor'ın sadece sonuçlara odaklanması", "Daha hızlı derleme", "Fayda yok"], a: 1, w: "Ders 12'de uzmanlar sadece son raporlarını HumanMessage(name=…) olarak döndürüyor." },
    { q: "Ders 12'nin ilk sürümünde rota uzmanı neden İstanbul–Ankara mesafesini bulamadı?", o: ["Model yanlış aracı çağırdı", "\"İstanbul\".lower() → \"i̇stanbul\" oldu ve sözlük eşleşmedi", "İnternet yoktu", "Mesafe tablosu boştu"], a: 1, w: "Python'un lower()'ı Türkçe İ'yi i + birleşik nokta yapar. Agent hataları çoğu zaman LLM'de değil, araç kodundadır. Trace'e bakmak bunu gösterir." },
  ],
  langsmith: [
    { q: "LangSmith'te bir \"evaluator\" nedir?", o: ["Trace'leri silen bir iş", "Agent çıktısını puanlayan fonksiyon (kural, trajectory ya da LLM-as-judge)", "Bir model sağlayıcı", "Prompt şablonu"], a: 1, w: "Dataset'teki her örnek için çıktıyı beklenene göre puanlar. Deneyler bu puanlarla karşılaştırılır." },
    { q: "Trace örneğinde 14,8 saniyenin büyük kısmı nereye gitti?", o: ["Araçlara", "LLM çağrılarına", "Ağ gecikmesine", "Checkpoint yazmaya"], a: 1, w: "Araçlar toplam 23 ms. Optimizasyon önce LLM çağrısı sayısını azaltmaktan geçer." },
    { q: "LangChain dışı kendi Python fonksiyonunu trace ağacına eklemek için ne kullanırsın?", o: ["@tool", "@traceable", "@entrypoint", "@before_model"], a: 1, w: "@traceable(run_type=\"tool\") gibi kullanılır. Anahtar yoksa sessizce normal fonksiyon olarak çalışır." },
  ],
  frameworkler: [
    { q: "Tüm agent framework'lerinin ortak çekirdeği nedir?", o: ["Vektör veritabanı", "Model → tool_calls → araç → gözlem döngüsü", "Graf yapısı", "Rol tanımları"], a: 1, w: "Farklar bu döngünün etrafına eklenen soyutlamalarda: roller, graflar, handoff'lar, hook'lar." },
    { q: "Eylemlerini JSON tool çağrısı yerine Python kodu yazarak yapan agent türü hangisi?", o: ["CrewAI Crew", "smolagents CodeAgent", "OpenAI Runner", "LangGraph ToolNode"], a: 1, w: "CodeAgent kodu sandbox'ta çalıştırır. Döngüler ve ara değişkenler tek adımda ifade edilebilir." },
    { q: "Uzun süren, insan onaylı, kalıcı durumlu bir üretim iş akışı için bu atölyenin önerisi?", o: ["smolagents", "LangGraph", "Saf prompt", "CrewAI Crew (sequential)"], a: 1, w: "Checkpoint, interrupt, time travel ve LangSmith entegrasyonu LangGraph'ın en güçlü olduğu alan." },
  ],
  proje: [
    { q: "Filo Pilot'ta \"varışta %15 şarj kalır mı?\" hesabını kim yapıyor?", o: ["LLM kafadan", "uygunluk_analizi aracı, deterministik kodla", "LangSmith", "Kullanıcı"], a: 1, w: "Kural: hesabı araç yapar, LLM yorumlar. LLM'ler aritmetikte güvenilmezdir." },
    { q: "testler.py agent akışını LLM olmadan nasıl test ediyor?", o: ["Mock HTTP sunucusu ile", "Önceden yazılmış AIMessage'ları sırayla döndüren sahte bir model ile", "Testleri atlayarak", "LangSmith ile"], a: 1, w: "FakeMessagesListChatModel + bind_tools override. Onay, ret ve düzenleme akışları deterministik test ediliyor." },
    { q: "CLI'ı kapatıp açınca konuşmanın kaybolmaması için ilk adım ne?", o: ["Daha büyük model", "InMemorySaver yerine SqliteSaver/PostgresSaver", "Daha uzun system prompt", "Store'u kaldırmak"], a: 1, w: "InMemorySaver süreç belleğindedir. Kalıcı checkpointer konuşmayı diske ya da veritabanına yazar." },
  ],
};
