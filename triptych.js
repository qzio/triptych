// These are vars so that they just get redeclared if the script is re-executed
var ADDITIONAL_FORM_METHODS = ['PUT', 'PATCH', 'DELETE']
var EXISTING_TARGET_KEYWORDS = ['_self', '_blank', '_parent', '_top', '_unfencedTop']

/**
 * Return the function that performs the request and replacement when fired
 *
 * @param {string} rawUrl
 * @param {string} method
 * @param {FormData} formData
 * @param {string} target
 */
function ajax(rawUrl, method, formData, target) {
  // Remove the query string form the URL, if it's present
  const queryIndex = rawUrl.indexOf('?')
  let url = queryIndex > -1 ? rawUrl.substring(0, queryIndex) : rawUrl

  /** @param {Event} e */
  return async (e) => {
    // End immediately if there's an iFrame with the target name
    if (document.querySelector(`iframe[name="${target}"]`)) return null
    // This comes after the iFrame check so that normal iFrame targeting is preserved
    e.preventDefault()

    // Replace self if the target is `_this`, otherwise replace the target from a querySelector
    let targetElement
    if (target === '_this') {
      targetElement = e.target
    } else {
      targetElement = document.querySelector(target)
    }

    if (!targetElement) {
      console.error(`no element found for target ${target} - ignorning`)
      return null
    }

    // add a header to enable server-side detection of triptych requests
    const opts = {method, headers: {'X-Requested-With': 'Triptych'} }
    // If the methods allow for request bodies, add the data to the request body
    if (method !== 'GET' && method !== 'DELETE') {
      opts.body = formData
    // Otherwise, if there is formData at all, add it to the URL params
    } else if (formData != null) { // != null checks for both null and undefined
      const queryParams = (new URLSearchParams(formData)).toString()
      url += '?' + queryParams
    }

    const res = await fetch(url, opts)
    const responseText = await res.text()
    const template = document.createElement('template')
    // the responseText is from the server and is trusted
    template.innerHTML = responseText // nosemgrep: javascript.browser.security.insecure-document-method.insecure-document-method
    processNode(template.content)

    // @ts-ignore - all the targets are going to be Elements
    targetElement.replaceWith(template.content)
  }
}

/**
 * Add Triptych functionality to this DOM node and all its children
 *
 * @param {Document | Element} node
 */
function processNode(node) {
  // Find all the forms
  const forms = node.querySelectorAll('form')
  for (const form of forms) {
    const method = form.getAttribute('method')
    const target = form.getAttribute('target') || undefined
    // Only process forms that a) have subtree targets or b) have new methods
    if (target || ADDITIONAL_FORM_METHODS.includes(method)) {
      const url = form.getAttribute('action')
      const formData = new FormData(form)
      form.addEventListener('submit', ajax(url, method, formData, target))
    }
  }

  // Find the buttons with an action attribute
  const buttons = node.querySelectorAll('button[action]')
  for (const button of buttons) {
    const url = button.getAttribute('action')
    const target = button.getAttribute('target')
    const method = button.getAttribute('method') || 'GET'
    let formData
    if (button.getAttribute('name')) {
      formData = new FormData()
      formData.append(button.getAttribute('name'), button.getAttribute('value'))
    }
    button.addEventListener('click', ajax(url, method, formData, target))
  }

  // Find the links with a target attribute
  const links = node.querySelectorAll('a[target]')
  for (const link of links) {
    const target = link.getAttribute('target')
    const url = link.getAttribute('href')
    if (url && !EXISTING_TARGET_KEYWORDS.includes(target) ) {
      link.addEventListener('click', ajax(url, 'GET', undefined, target))
    }
  }
}

// Process all the nodes once when the DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => { processNode(document) })
} else {
  processNode(document)
}
