// The other people in the city (P4, F-41): one avatar per visitor connected to the gateway, at their real pose.
import React, { useMemo } from "react";
import { Text } from "@react-three/drei";
import { MADINAT_FONT } from "../data/fonts";
import { usePresence } from "../orchestrator/presence";
import { ArticulatedCharacter } from "./ArticulatedCharacter";
import { LIVE_WORLD_TELEMETRY } from "./worldLayout";

export const RemoteVisitors: React.FC = () => {
  const visitors = usePresence((s) => s.visitors);
  const you = usePresence((s) => s.you);
  const speaking = usePresence((s) => s.speaking);
  const here = useMemo(
    () =>
      Object.values(visitors).filter((v) => v.id !== you && v.zone === "city"),
    [visitors, you],
  );
  const me = LIVE_WORLD_TELEMETRY.playerPos;
  return (
    <group>
      {here.map((v) => (
        <group
          key={v.id}
          position={[v.x, v.y - 0.35, v.z]}
          rotation={[0, v.ry, 0]}
          userData={{ visitor: v.name }}
        >
          <ArticulatedCharacter
            tunicColor={v.color}
            accentColor="#e0aa42"
            skinColor="#a86b3c"
            mode="idle"
          />
          {/* A tag right in front of the camera would cover the screen: show it from 3 m. */}
          {Math.hypot(v.x - me[0], v.z - me[2]) > 3 && (
            <Text
              font={MADINAT_FONT}
              position={[0, 2.5, 0]}
              fontSize={0.42}
              color="#f8fafc"
              outlineWidth={0.03}
              outlineColor="#020617"
              anchorX="center"
            >
              {`${speaking[v.id] ? "♪ " : ""}${v.name}`}
            </Text>
          )}
        </group>
      ))}
    </group>
  );
};
