"""Registry of tools the AI Parts Assistant is allowed to invoke."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable

from app.parts_assistant.tools.base import ToolHandler

ALLOWED_HTTP_METHODS = frozenset({"GET"})


@dataclass(frozen=True)
class ToolDefinition:
    name: str
    description: str
    http_method: str
    path_template: str


class UnknownToolError(ValueError):
    """Raised when a tool name is not registered or has no bound handler."""


class ToolRegistry:
    """Only tools registered and bound in code can be executed."""

    def __init__(self, tools: Iterable[ToolDefinition] = ()) -> None:
        self._tools: dict[str, ToolDefinition] = {}
        self._handlers: dict[str, ToolHandler] = {}
        for tool in tools:
            self.register(tool)

    def register(self, tool: ToolDefinition) -> None:
        if tool.http_method.upper() not in ALLOWED_HTTP_METHODS:
            raise ValueError(
                f"Tool '{tool.name}' must be read-only; allowed methods: {sorted(ALLOWED_HTTP_METHODS)}"
            )
        if tool.name in self._tools:
            raise ValueError(f"Tool '{tool.name}' is already registered")
        self._tools[tool.name] = tool

    def bind(self, name: str, handler: ToolHandler) -> None:
        if name not in self._tools:
            raise UnknownToolError(f"Tool '{name}' is not registered")
        if name in self._handlers:
            raise ValueError(f"Tool '{name}' already has a handler")
        self._handlers[name] = handler

    def get(self, name: str) -> ToolDefinition | None:
        return self._tools.get(name)

    def has(self, name: str) -> bool:
        return name in self._tools

    def list_tools(self) -> list[ToolDefinition]:
        return list(self._tools.values())

    def list_executable_tools(self) -> list[ToolDefinition]:
        return [tool for name, tool in self._tools.items() if name in self._handlers]

    async def execute(self, name: str, arguments: Any, *, access_token: str) -> dict[str, Any]:
        handler = self._handlers.get(name)
        if handler is None:
            raise UnknownToolError(f"Tool '{name}' is not executable")
        return await handler(arguments, access_token)
