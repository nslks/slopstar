import type { components } from "@slopstar/shared/api";

type Schemas = components["schemas"];
export type Invitation = Schemas["Invitation"];

async function send(method: string, path: string, body?: object): Promise<Response> {
  const response = await fetch(`/api/phones${path}`, {
    method,
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw new Error(`Phones failed with status ${String(response.status)}`);
  return response;
}

export async function phonesAvailable(): Promise<boolean> {
  return ((await (await send("GET", "")).json()) as Schemas["PhoneAccess"]).available;
}

export async function invite(): Promise<Invitation> {
  return (await (await send("POST", "/invitation")).json()) as Invitation;
}

export async function withdraw(): Promise<void> {
  await send("DELETE", "/invitation");
}

export async function takeOffers(): Promise<Schemas["PhoneOffer"][]> {
  return (await (await send("POST", "/offers/take")).json()) as Schemas["PhoneOffer"][];
}

export async function answer(guestId: string, description: string): Promise<void> {
  await send("PUT", `/guests/${guestId}/answer`, { description });
}

export async function dismiss(guestId: string): Promise<void> {
  await send("DELETE", `/guests/${guestId}`);
}
