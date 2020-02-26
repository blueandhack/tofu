export const formatUserEmail = email => {
  try {
    // lower case email
    const formattedEmail = email.toLowerCase()
    // remove dot from email
    // const emailArray = formattedEmail.split('@')
    // formattedEmail = emailArray[0].replace(/./g, '') + '@' + emailArray[1]
    return formattedEmail
  } catch (error) {
    return email
  }
}
