import type { ReactNode } from 'react';
import { GestureIcon } from '../tutorial/parts';
import type { Gesture } from '../tutorial/steps';

/** A note over the map while a tool waits for the visitor: the gesture as a small picture, then the words. */
export default function Hint({ gesture, children }: { gesture: Gesture; children: ReactNode }) {
  return (
    <div className="hint" role="status">
      <GestureIcon kind={gesture} />
      <span>{children}</span>
    </div>
  );
}
