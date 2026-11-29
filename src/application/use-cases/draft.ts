import type { DraftRepository, SessionDraft } from '../ports';

export class LoadDraft {
  constructor(private readonly repo: DraftRepository) {}
  execute(): SessionDraft | null {
    return this.repo.load();
  }
}

export class SaveDraft {
  constructor(private readonly repo: DraftRepository) {}
  execute(draft: SessionDraft): void {
    this.repo.save(draft);
  }
}
