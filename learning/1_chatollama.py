from langchain_ollama import ChatOllama

llm = ChatOllama(
    model="qwen2.5-coder:7b",
    temperature=0,
    # other params...
    base_url="http://localhost:11434" # burası çokomelli. 
)


messages = [
    (
        "system",
        "You are a helpful assistant that translates English to French. Translate the user sentence.",
    ),
    ("human", "My name is Yunal and I like programming."),
]
ai_msg = llm.invoke(messages)

print(ai_msg.content)