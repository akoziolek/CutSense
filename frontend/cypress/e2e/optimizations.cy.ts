const apiUrl = () => Cypress.expose('apiUrl') as string
const PATTERN = 'Wrap Midi Dress' // seeded public pattern

interface PatternCandidate {
  id: number
  name: string
}

const findPatternWithPieces = () =>
  cy
    .request<{ items: PatternCandidate[] }>(`${apiUrl()}/patterns?page=1&limit=50&sort=name_asc`)
    .then(({ body }) => {
      const findAt = (index: number): Cypress.Chainable<PatternCandidate> => {
        const pattern = body.items[index]
        if (!pattern) {
          throw new Error('No accessible pattern with pieces is available for optimization E2E')
        }

        return cy
          .request<{ pieces: unknown[] }>(`${apiUrl()}/patterns/${pattern.id}`)
          .then(({ body: details }) => {
            if (details.pieces.length > 0) return cy.wrap(pattern)
            return findAt(index + 1)
          })
      }

      return findAt(0)
    })

describe('Optimizations', () => {
  it('lets a guest run an optimization on a custom fabric but not save it', () => {
    findPatternWithPieces().then(({ name }) => {
      cy.runOptimization({ pattern: name, widthCm: 150, heightCm: 400 })
      cy.contains('h2', 'Statistics').should('be.visible')
      cy.contains('Remaining fabric').should('be.visible')
      cy.contains('button', 'Sign in to save').should('be.visible')
      cy.get('[aria-label="Toggle theme"]').should('exist')
    })
  })

  it('does not show saved optimizations to a guest', () => {
    cy.visitApp('/optimizations')
    cy.contains('Sign in to see your saved optimizations').should('be.visible')
  })

  it('blocks the wizard steps until required data is chosen', () => {
    cy.visitApp('/optimizations/new')
    cy.contains('button', 'Next').should('be.disabled')
    cy.contains('[role=button]', PATTERN).click()
    cy.contains('button', 'Next').should('not.be.disabled')
  })

  it('exports the result to a PDF (A4)', () => {
    cy.loginAs(1)
    findPatternWithPieces().then(({ name }) => {
      cy.runOptimization({ pattern: name, widthCm: 150, heightCm: 400, community: true })

      cy.intercept('GET', '**/optimizations/runs/*/pdf*').as('pdf')
      cy.get('button:has(svg.lucide-download)').click()
      cy.contains('[role=menuitem]', 'A4 sheet with scale').click()
      cy.wait('@pdf').its('response.statusCode').should('eq', 200)
    })
  })

  it('runs, saves, renames, lists and deletes an optimization', () => {
    const name = `E2E opt ${Date.now()}`.slice(0, 35)
    const renamed = `${name} v2`.slice(0, 35)

    cy.loginAs(1)
    findPatternWithPieces().then(({ name: patternName }) => {
      cy.runOptimization({
        pattern: patternName,
        widthCm: 150,
        heightCm: 400,
        algorithm: 'Deep and Thorough',
        community: true,
      })

      // ---- save
      cy.contains('button', 'Save').click()
      cy.get('#optimization-name').clear()
      cy.get('#optimization-name').type(name)
      cy.get('[role=dialog] [data-modal-confirm]').click()
      cy.location('pathname', { timeout: 20_000 }).should('match', /\/optimizations\/\d+$/)
      cy.contains(name).should('be.visible')

      // ---- appears on the list and can be found by search
      cy.visitApp('/optimizations')
      cy.get('input[placeholder="Search optimizations..."]').type(name)
      cy.contains('td', name).should('be.visible')
      cy.contains('td', patternName).should('be.visible')
      cy.contains('td', name).click()
      cy.location('pathname').should('match', /\/optimizations\/\d+$/)

      // ---- rename from details
      cy.get('[aria-label="Actions menu"]').click()
      cy.contains('[role=menuitem]', 'Edit').click()
      cy.get('#optimization-name').clear()
      cy.get('#optimization-name').type(renamed)
      cy.get('[role=dialog] [data-modal-confirm]').click()
      cy.contains(renamed).should('be.visible')

      // ---- delete
      cy.get('[aria-label="Actions menu"]').click()
      cy.contains('[role=menuitem]', 'Delete').click()
      cy.get('[role=dialog] [data-modal-confirm]').click()
      cy.location('pathname').should('eq', '/optimizations')
      cy.contains(renamed).should('not.exist')
    })
  })

  it('shows "not found" for an expired run', () => {
    cy.visitApp('/optimizations/run/00000000-0000-4000-8000-000000000000')
    cy.contains('Optimization not found').should('be.visible')
  })
})

export{}
