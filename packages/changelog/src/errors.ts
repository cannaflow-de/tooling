export class ChangelogError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ChangelogError';
    }
}
