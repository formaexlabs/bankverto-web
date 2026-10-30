export async function headers() { return new Headers(); }
export async function cookies() { return { get: (name: string) => name === 'bankverto_ca_workspace' ? { value: 'synthetic-practice' } : undefined, getAll: () => [] }; }
