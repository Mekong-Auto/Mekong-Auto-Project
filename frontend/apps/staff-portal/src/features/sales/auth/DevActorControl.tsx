import { SALES_DEV_ACTORS } from './dev-actors';
import { useSalesAuth } from './useSalesAuth';

export function DevActorControl() {
  const { devAuthEnabled, snapshot, selectDevActor, clearActor } = useSalesAuth();

  if (!devAuthEnabled) {
    return null;
  }

  const currentValue =
    snapshot.mode === 'dev'
      ? `${snapshot.userId}:${snapshot.role}`
      : '';

  return (
    <div className="sales-dev-actor-control" data-testid="dev-actor-control">
      <label>
        <span>Phiên Dev Sales: </span>
        <select
          aria-label="Chọn actor dev Sales"
          value={currentValue}
          onChange={(event) => {
            const value = event.target.value;
            if (!value) {
              clearActor();
              return;
            }
            const found = SALES_DEV_ACTORS.find(
              (actor) => `${actor.id}:${actor.role}` === value,
            );
            if (found) {
              selectDevActor(found);
            }
          }}
        >
          <option value="">-- Chưa chọn actor (Anonymous) --</option>
          {SALES_DEV_ACTORS.map((actor) => (
            <option key={`${actor.id}:${actor.role}`} value={`${actor.id}:${actor.role}`}>
              {actor.label}
            </option>
          ))}
        </select>
      </label>
      {snapshot.mode === 'dev' && (
        <button onClick={clearActor} type="button">
          Đăng xuất dev
        </button>
      )}
    </div>
  );
}
