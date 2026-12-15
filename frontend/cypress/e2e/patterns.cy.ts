const apiUrl = () => Cypress.expose('apiUrl') as string

describe('Patterns', () => {
  describe('as a guest', () => {
    it('lists only public patterns and searches them', () => {
      cy.visitApp('/patterns')
      cy.contains('Oversized Button-Down Shirt').should('be.visible')
      cy.contains('Pleated Suit Trousers').should('be.visible')

      cy.get('input[placeholder="Search patterns..."]').type('Wrap')
      cy.contains('Wrap Midi Dress').should('be.visible')
      cy.contains('Pleated Suit Trousers').should('not.exist')

      cy.get('[aria-label="Clear search"]').click()
      cy.contains('Pleated Suit Trousers').should('be.visible')
    })

    it('opens pattern details with pieces and the optimize button', () => {
      cy.visitApp('/patterns')
      cy.contains('Oversized Button-Down Shirt').click()
      cy.location('pathname').should('match', /\/patterns\/\d+$/)
      cy.contains('h1', 'Oversized Button-Down Shirt').should('be.visible')
      cy.contains(/Pattern pieces \(\d+\)/).should('be.visible')
      cy.contains('button', 'Optimize').should('be.visible')
    })

    it('shows "not found" for a missing pattern', () => {
      cy.visitApp('/patterns/99999999')
      cy.contains('Pattern not found').should('be.visible')
    })
  })

  describe('as a logged-in user', () => {
    const name = `E2E pattern ${Date.now()}`

    beforeEach(() => cy.loginAs(1))

    it('creates a pattern through the wizard, then deletes it', () => {
      cy.intercept('POST', '**/patterns/analyze-boundary', {
        shapes: [
          [
            { pctX: 20, pctY: 20 },
            { pctX: 80, pctY: 20 },
            { pctX: 80, pctY: 80 },
            { pctX: 20, pctY: 80 },
          ],
        ],
        imageWidth: 400,
        imageHeight: 300,
        pxPerMm: 2,
        arucoDetected: false,
        rectifiedImageBase64: null,
      }).as('analyze')

      cy.visitApp('/patterns/new')

      // 1. upload
      cy.uploadImage()
      cy.contains('button', 'Calibrate').should('not.be.disabled').click()

      // 2. configuration (boundary comes from the stubbed shapes engine)
      cy.wait('@analyze')
      cy.contains('button', 'Next').should('not.be.disabled').click()

      // 3. pieces
      cy.contains('Piece 1').should('be.visible')
      cy.contains('button', 'Next step').should('not.be.disabled').click()

      // 4. details
      cy.get('#pattern-name').type(name)
      cy.contains('button', 'Save').should('not.be.disabled').click()

      cy.location('pathname', { timeout: 20_000 }).should('match', /\/patterns\/\d+$/)
      cy.contains('h1', name).should('be.visible')
      cy.contains('Visibility').should('be.visible')

      // delete from details
      cy.get('[aria-label="Actions menu"]').click()
      cy.contains('[role=menuitem]', 'Delete').click()
      cy.get('[role=dialog] [data-modal-confirm]').click()
      cy.location('pathname').should('eq', '/patterns')
    })

    it('rates a public pattern of another user', () => {
      // user 9 is not the author of the seeded "Pleated Suit Trousers"
      cy.loginAs(9)
      cy.request(`${apiUrl()}/patterns?q=Pleated&limit=1`).then(({ body }) => {
        const id = body.items[0].id as number
        cy.request(`${apiUrl()}/patterns/${id}`).then(({ body: pattern }) => {
          const next = ((pattern.userRating ?? 0) % 5) + 1
          cy.visitApp(`/patterns/${id}`)
          cy.get('[aria-label="Rate this pattern"]').click()
          cy.get(`[role=radio][aria-label="${next} ${next === 1 ? 'star' : 'stars'}"]`).click()
          cy.contains(/Rating (saved|updated)/).should('be.visible')
        })
      })
    })
  })
})