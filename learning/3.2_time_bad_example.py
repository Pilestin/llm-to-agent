from langchain.tools import tool
from langchain.chat_models import init_chat_model

# Model - LLM
from langchain_ollama import ChatOllama

model = ChatOllama(
    model="qwen3:8b",
    temperature=0,
    # other params...,
    base_url="http://localhost:11434"
)

# model = init_chat_model(
#     "qwen3:8b",
#     temperature=0
# )
# Toollar
@tool
def my_function0() -> int:
    """myfunction0"""
    import datetime
    return datetime.datetime.now().strftime("%H:%M:%S")

@tool
def myfunction1(a, b):
    """myfunction1"""
    return a * b

@tool
def myfunction2(a, b):
    """myfunction2"""
    return a + b

@tool
def myfunction3(a, b):
    """myfunction3"""
    return a - b

@tool
def myfunction4(a, b) :
    """myfunction4"""
    return a / b


# Augment the LLM with tools
tools = [myfunction4, myfunction3, myfunction2, myfunction1, my_function0]
tools_by_name = {tool.name: tool for tool in tools}
model_with_tools = model.bind_tools(tools)

# ---------------------------------------------------------------------

from langchain.messages import AnyMessage
from typing_extensions import TypedDict, Annotated
import operator

class MessagesState(TypedDict):
    messages: Annotated[list[AnyMessage], operator.add]
    llm_calls: int

# ---------------------------------------------------------------------

from langchain.messages import SystemMessage
def llm_call(state: dict):
    """LLM decides whether to call a tool or not"""

    return {
        "messages": [
            model_with_tools.invoke(
                [
                    SystemMessage(
                        content="You are a helpful assistant tasked with performing arithmetic on a set of inputs."
                    )
                ]
                + state["messages"]
            )
        ],
        "llm_calls": state.get('llm_calls', 0) + 1
    }
    
# ---------------------------------------------------------------------
    
    
from langchain.messages import ToolMessage
def tool_node(state: dict):
    """Performs the tool call"""

    result = []
    for tool_call in state["messages"][-1].tool_calls:
        tool = tools_by_name[tool_call["name"]]
        observation = tool.invoke(tool_call["args"])
        result.append(ToolMessage(content=observation, tool_call_id=tool_call["id"]))
    return {"messages": result}

# ---------------------------------------------------------------------

from typing import Literal
from langgraph.graph import StateGraph, START, END
def should_continue(state: MessagesState) -> Literal["tool_node", END]:
    """Decide if we should continue the loop or stop based upon whether the LLM made a tool call"""

    messages = state["messages"]
    last_message = messages[-1]

    # If the LLM makes a tool call, then perform an action
    if last_message.tool_calls:
        return "tool_node"

    # Otherwise, we stop (reply to the user)
    return END

# ---------------------------------------------------------------------

# Build workflow
agent_builder = StateGraph(MessagesState)

# Add nodes
agent_builder.add_node("llm_call", llm_call)
agent_builder.add_node("tool_node", tool_node)

# Add edges to connect nodes
agent_builder.add_edge(START, "llm_call")
agent_builder.add_conditional_edges(
    "llm_call",
    should_continue,
    ["tool_node", END]
)
agent_builder.add_edge("tool_node", "llm_call")

# Compile the agent
agent = agent_builder.compile()

# Show the agent
from IPython.display import Image, display
# display(Image(agent.get_graph(xray=True).draw_mermaid_png()))
# Grafiği oluştur
# png_data = agent.get_graph(xray=True).draw_mermaid_png()

# # Dosya olarak kaydet
# with open("images/agent_mimari_grafigi.png", "wb") as f:
#     f.write(png_data)

# print("✅ Ajanın şeması 'agent_mimari_grafigi.png' adıyla kaydedildi! Klasörünü kontrol et.")

# Invoke
from langchain.messages import HumanMessage
messages = [HumanMessage(content="saat kaç")]
messages = agent.invoke({"messages": messages})
for m in messages["messages"]:
    m.pretty_print()