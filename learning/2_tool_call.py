from typing import List

from langchain.messages import AIMessage
from langchain.tools import tool
from langchain_ollama import ChatOllama


@tool
def validate_user(user_id: int, addresses: List[str]) -> bool:
    """Validate user using historical addresses.

    Args:
        user_id (int): the user ID.
        addresses (List[str]): Previous addresses as a list of strings.
    """
    return True


llm = ChatOllama(
    model="qwen2.5:3b",
    validate_model_on_init=True,
    temperature=0,
    base_url="http://localhost:11434"  
).bind_tools([validate_user])

result = llm.invoke(
    "Could you validate user 123? They previously lived at "
    "123 Fake St in Boston MA and 234 Pretend Boulevard in "
    "Houston TX."
)

import json 
if isinstance(result, AIMessage) and result.tool_calls:
    print("---------------"*5)
    print("AI Full Response:")
    print(json.dumps(result.model_dump(), indent=4, ensure_ascii=False))
    
    
    print("---------------"*5)
    print("Tool Calls:")
    print(json.dumps(result.tool_calls, indent=4, ensure_ascii=False))
    
    
    
    
    print("---------------"*5)
    print("AI Content:")
    print(json.dumps(result.content, indent=4, ensure_ascii=False))
    print("burası çokomelli. AI content boş geldi çünkü tool çağrısı yapıldı")
