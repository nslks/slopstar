import { expect, it } from "vitest";

import { addSinger, changeSinger, isTaken, obstacle, removeSinger, type Singer } from "./singers";

function lobby(count: number): Singer[] {
  let singers: Singer[] = [];
  for (let i = 0; i < count; i += 1) singers = addSinger(singers);
  return singers;
}

it("adds up to four singers and reuses a free place", () => {
  expect(lobby(5).map(({ name }) => name)).toEqual([
    "Player 1",
    "Player 2",
    "Player 3",
    "Player 4",
  ]);
  const refilled = addSinger(removeSinger(lobby(3), 1));
  expect(refilled.map(({ slot }) => slot)).toEqual([0, 1, 2]);
});

it("assigns every input once", () => {
  const singers = changeSinger(lobby(2), 0, { deviceId: "usb" });
  expect(isTaken(singers, 1, "usb")).toBe(true);
  expect(isTaken(singers, 0, "usb")).toBe(false);
});

it("explains what prevents a start", () => {
  const ready = changeSinger(lobby(1), 0, { deviceId: "usb" });
  expect(obstacle([], () => true)).toBe("singer");
  expect(obstacle(changeSinger(ready, 0, { name: " " }), () => true)).toBe("name");
  expect(obstacle(lobby(1), () => true)).toBe("microphone");
  expect(obstacle(ready, () => false)).toBe("microphone");
  expect(obstacle(ready, (id) => id === "usb")).toBeNull();
});
