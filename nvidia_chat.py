import os
import sys

from openai import OpenAI


def main() -> None:
    api_key = os.getenv("NVIDIA_API_KEY")
    if not api_key:
        sys.exit("Falta la variable de entorno NVIDIA_API_KEY.")

    client = OpenAI(
        base_url="https://integrate.api.nvidia.com/v1",
        api_key=api_key,
    )

    completion = client.chat.completions.create(
        model="nvidia/nemotron-3.5-lightning-30b-a3b",
        messages=[
            {
                "role": "user",
                "content": "Write a limerick about the wonders of GPU computing.",
            }
        ],
        temperature=1,
        top_p=0.95,
        max_tokens=16384,
        extra_body={
            "chat_template_kwargs": {"enable_thinking": True},
            "reasoning_budget": 16384,
        },
        stream=True,
    )

    for chunk in completion:
        if not chunk.choices:
            continue

        delta = chunk.choices[0].delta
        reasoning = getattr(delta, "reasoning_content", None)
        if reasoning:
            print(reasoning, end="", flush=True)
        if delta.content is not None:
            print(delta.content, end="", flush=True)

    print()


if __name__ == "__main__":
    main()
