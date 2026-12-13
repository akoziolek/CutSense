/// <reference types="cypress" />

const api = (path: string) => `${Cypress.expose('apiUrl')}${path}`

declare global {
  namespace Cypress {
    interface Chainable {
      /** Logs in as a seeded user by setting a signed session cookie (Google OAuth can't be automated). */
      loginAs(userId: number): Chainable<void>
      /** cy.visit with English locale and a clean wizard draft (IndexedDB). */
      visitApp(path?: string): Chainable<void>
      /** Uploads a generated PNG into the (hidden) file input. */
      uploadImage(name?: string): Chainable<void>
      /** Walks through the optimization wizard (guest or logged in) and lands on the run page. */
      runOptimization(opts: {
        pattern: string
        widthCm: number
        heightCm: number
        algorithm?: string
        community?: boolean
      }): Chainable<void>
    }
  }
}

Cypress.Commands.add('loginAs', (userId) => {
  cy.session(
    ['user', userId],
    () => {
      cy.task('signSession', userId).then((token) => cy.setCookie('session', token as string))
    },
    {
      validate() {
        cy.request({ url: api('/users/me'), failOnStatusCode: false })
          .its('status')
          .should('eq', 200)
      },
    },
  )
})

Cypress.Commands.add('visitApp', (path = '/') => {
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem('user-locale', 'en')
      win.indexedDB.deleteDatabase('keyval-store') // idb-keyval: wizard drafts
    },
  })
})

Cypress.Commands.add('uploadImage', (name = 'sheet.png') => {
  cy.task('png', { width: 400, height: 300 }).then((b64) => {
    cy.get('input[type=file]').selectFile(
      {
        contents: Cypress.Buffer.from(b64 as string, 'base64'),
        fileName: name,
        mimeType: 'image/png',
      },
      { force: true },
    )
  })
})

Cypress.Commands.add(
  'runOptimization',
  ({ pattern, widthCm, heightCm, algorithm = 'Quick and Simple', community = false }) => {
    cy.visitApp(`/optimizations/new${community ? '?community=1' : ''}`)

    // 1. pattern
    cy.contains('[role=button]', pattern).click()
    cy.contains('button', 'Next').click()

    // 2. elements (default allowances are loaded from the API)
    cy.contains('h2', 'Piece #1').should('be.visible')
    cy.contains('button', 'Next').should('not.be.disabled').click()

    // 3. fabrics: all pieces -> one custom fabric
    cy.contains('button', 'Select all').click()
    cy.get('[aria-label="Add fabric"]').click()
    cy.contains('[role=dialog] button', 'Custom dimensions').click()
    cy.get('#fabric-width').type(String(widthCm))
    cy.get('#fabric-height').type(String(heightCm))
    cy.contains('[role=dialog] button', 'OK').should('not.be.disabled').click()
    cy.contains('button', 'Next').should('not.be.disabled').click()

    // 4. algorithm
    cy.contains(algorithm).click()
    cy.contains('button', 'Prepare configuration').should('not.be.disabled').click()

    cy.location('pathname', { timeout: 90_000 }).should(
      'match',
      /\/optimizations\/run\/[0-9a-f-]{36}$/,
    )
    cy.contains('h2', 'Placement of pieces', { timeout: 20_000 }).should('be.visible')
  },
)

export {}
