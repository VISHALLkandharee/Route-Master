import {
  activePets,
  joinNames,
  petDescription,
  petIdsToSave,
  petsForVisit,
  petsFromCells,
  petWarnings,
  splitPetNames,
  type Pet,
} from '@/lib/pets'

function pet(id: string, overrides: Partial<Pet> = {}): Pet {
  return {
    id,
    name: id,
    breed: null,
    size: null,
    may_bite: false,
    care_notes: null,
    rabies_expires_on: null,
    deleted_at: null,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('petsForVisit', () => {
  const pets = [pet('Max', { created_at: '2026-12-02T00:00:00Z' }), pet('Bella'), pet('Old', { deleted_at: 'x' })]

  it('shows every current pet, in the order added, when no choice was saved', () => {
    expect(petsForVisit(pets, null).map((p) => p.name)).toEqual(['Bella', 'Max'])
    expect(petsForVisit(undefined, null)).toEqual([])
  })

  it('shows only the chosen pets and never a removed one', () => {
    expect(petsForVisit(pets, ['Max', 'Old']).map((p) => p.name)).toEqual(['Max'])
  })
})

describe('petIdsToSave', () => {
  const pets = [pet('a'), pet('b')]

  it('saves "all" as null so a pet added later is included', () => {
    expect(petIdsToSave(['b', 'a'], pets)).toBeNull()
    expect(petIdsToSave(null, pets)).toBeNull()
  })

  it('keeps a real choice and drops pets that are gone', () => {
    expect(petIdsToSave(['b'], pets)).toEqual(['b'])
    expect(petIdsToSave(['gone'], pets)).toBeNull()
  })

  it('does not lose the choice while the client list is still loading', () => {
    expect(petIdsToSave(['b'], [])).toEqual(['b'])
  })
})

describe('petWarnings', () => {
  it('warns about biting and a vaccine that runs out before the visit', () => {
    expect(petWarnings(pet('a', { may_bite: true, rabies_expires_on: '2026-12-27' }), '2026-12-28')).toEqual([
      'May bite',
      'Rabies vaccine expired',
    ])
  })

  it('accepts the vaccine on its last day, and says nothing when no date is saved', () => {
    expect(petWarnings(pet('a', { rabies_expires_on: '2026-12-28' }), '2026-12-28')).toEqual([])
    expect(petWarnings(pet('a'), '2026-12-28')).toEqual([])
  })
})

describe('text helpers', () => {
  it('joins names and describes a pet', () => {
    expect(joinNames(['Bella'])).toBe('Bella')
    expect(joinNames(['Bella', 'Max', 'Coco'])).toBe('Bella, Max and Coco')
    expect(petDescription({ breed: 'Poodle', size: 'extra_large' })).toBe('Poodle, extra large')
    expect(petDescription({ breed: null, size: 'small' })).toBe('Small')
    expect(activePets(null)).toEqual([])
  })

  it('splits several pets in one cell without cutting names that contain "and"', () => {
    expect(splitPetNames('Bella & Max')).toEqual(['Bella', 'Max'])
    expect(splitPetNames('Sandy and Andy; Coco')).toEqual(['Sandy', 'Andy', 'Coco'])
    expect(splitPetNames('  ')).toEqual([])
  })

  it('pairs breeds with names only when the counts match', () => {
    expect(petsFromCells('Bella; Max', 'Poodle; Lab').map((p) => p.breed)).toEqual(['Poodle', 'Lab'])
    expect(petsFromCells('Bella', 'Lab, mixed')[0].breed).toBe('Lab, mixed')
    expect(petsFromCells('', 'Poodle')).toEqual([])
  })
})
