# MCP Client

A TypeScript MCP client that connects to a locally hosted LLM via Ollama and integrates with a ROS2 MCP server for additional tools.

## Setup

1. Ensure Ollama is running and the desired model is pulled (e.g., `ollama pull qwen2:72b`).
2. Ensure the ROS MCP server is set up at `/home/blaine/ros-mcp-server` (using `uv` and `server.py`).
3. Install dependencies: `npm install`
4. Build: `npm run build`
5. Run: `npm start`

## Usage

- The client connects to the ROS MCP server and lists tools.
- It prompts for user input through the terminal.
- Runs an agent loop where the LLM can decide to call tools based on the prompt.
- The LLM is instructed to output JSON for tool calls (e.g., `{"tool": "tool_name", "args": {...}}`).
- Modify the system prompt in `src/index.ts` for different behaviors.

For full MCP integration and advanced usage, refer to the [Model Context Protocol](https://modelcontextprotocol.io/).
