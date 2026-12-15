describe('Fabrics (logged-in library)', () => {
  const name = `E2E fabric ${Date.now()}`
  const renamed = `${name} v2`

  it('is not available for guests', () => {
    cy.visitApp('/fabrics')
    cy.location('search').should('include', 'login=1')
  })

  it('lists seeded fabrics of the user', () => {
    cy.loginAs(1)
    cy.visitApp('/fabrics')
    cy.contains('h1', 'Fabrics').should('be.visible')
    cy.contains(/\d+ found/).should('be.visible')
  })

  it('creates, favourites, edits and deletes a fabric', () => {
    cy.loginAs(1)
    cy.intercept('POST', '**/fabrics/analyze-boundary', {
      shapes: [
        [
          { pctX: 10, pctY: 10 },
          { pctX: 90, pctY: 10 },
          { pctX: 90, pctY: 90 },
          { pctX: 10, pctY: 90 },
        ],
      ],
      imageWidth: 400,
      imageHeight: 300,
      pxPerMm: 2,
      arucoDetected: false,
      rectifiedImageBase64: null,
    }).as('analyze')

    // ---- create
    cy.visitApp('/fabrics/new')
    cy.uploadImage('fabric.png')
    cy.contains('button', 'Calibrate').should('not.be.disabled').click()
    cy.wait('@analyze')
    cy.contains('button', 'Next').should('not.be.disabled').click()
    cy.get('#fabric-name').type(name)
    cy.contains('button', 'Save').should('not.be.disabled').click()

    cy.location('pathname', { timeout: 20_000 }).should('match', /\/fabrics\/\d+$/)
    cy.contains('h1', name).should('be.visible')
    cy.contains('Area').should('be.visible')

    // ---- favourite
    cy.get('[aria-label="Add to favourites"]').click()
    cy.get('[aria-label="Remove from favourites"]').should('have.attr', 'aria-pressed', 'true')

    // ---- edit
    cy.get('[aria-label="Actions menu"]').click()
    cy.contains('[role=menuitem]', 'Edit').click()
    cy.location('pathname').should('match', /\/fabrics\/\d+\/edit$/)
    cy.get('#fabric-name').clear().type(renamed)
    cy.contains('button', 'Save').click()
    cy.location('pathname').should('match', /\/fabrics\/\d+$/)
    cy.contains('h1', renamed).should('be.visible')

    // ---- it is searchable in the list
    cy.visitApp('/fabrics')
    cy.get('input[placeholder="Search fabrics..."]').type(renamed)
    cy.contains(renamed).click()

    // ---- delete
    cy.get('[aria-label="Actions menu"]').click()
    cy.contains('[role=menuitem]', 'Delete').click()
    cy.get('[role=dialog] [data-modal-confirm]').click()
    cy.location('pathname').should('eq', '/fabrics')
    cy.contains(renamed).should('not.exist')
  })

  it('blocks leaving the wizard with unsaved changes until confirmed', () => {
    cy.loginAs(1)
    cy.visitApp('/fabrics/new')
    cy.uploadImage('fabric.png')
    cy.get('[aria-label="Go back"], button').filter(':has(svg.lucide-x)').first().click()
    cy.contains('[role=dialog]', 'Discard changes?').should('be.visible')
    cy.contains('button', 'Continue editing').click()
    cy.location('pathname').should('eq', '/fabrics/new')
  })
})
