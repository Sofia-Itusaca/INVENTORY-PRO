
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import App from "./App.jsx";

vi.mock("./api", () => ({
  api: {
    summary: vi.fn().mockResolvedValue({
      total_products: 4,
      total_categories: 2,
      total_units: 18,
      inventory_value: "950.00",
      low_stock: 1,
      out_of_stock: 0,
    }),
    products: vi.fn().mockResolvedValue([]),
    inactiveProducts: vi.fn().mockResolvedValue([]),
    recentProducts: vi.fn().mockResolvedValue([]),
    categories: vi.fn().mockResolvedValue([]),
    inventory: vi.fn().mockResolvedValue([]),
  },
}));

describe("Inventory App", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          version: "2.0.0",
          environment: "green",
        }),
      })
    );
  });

  it("muestra el dashboard y sus indicadores", async () => {
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Dashboard" })
    ).toBeInTheDocument();

    expect(screen.getByText("Productos activos")).toBeInTheDocument();
    expect(screen.getAllByText("Categorías").length).toBeGreaterThan(0);
    expect(screen.getByText("Unidades en inventario")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("permite navegar a la sección de existencias", async () => {
    render(<App />);

    fireEvent.click(
      screen.getAllByRole("button", { name: /Existencias/ })[0]
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Existencias" })
    ).toBeInTheDocument();
  });

  it("permite abrir la sección de productos inactivos", async () => {
    render(<App />);

    fireEvent.click(
      screen.getAllByRole("button", { name: /Inactivos/ })[0]
    );

    expect(
      await screen.findByRole("heading", { name: "Productos inactivos" })
    ).toBeInTheDocument();
  });
});
