import { config } from '../config.js';
import { MemoryRepository } from './memoryRepo.js';
import { PrismaRepository } from './prismaRepo.js';
import type { Repository } from './types.js';

let activeRepo: Repository | null = null;

export function getRepository(): Repository {
  if (!activeRepo) {
    if (config.useInMemoryDb) {
      activeRepo = new MemoryRepository(true);
    } else {
      activeRepo = new PrismaRepository();
    }
  }
  return activeRepo;
}

export function setRepository(repo: Repository): void {
  activeRepo = repo;
}
